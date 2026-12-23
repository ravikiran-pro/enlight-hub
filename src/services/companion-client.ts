import type { SQLiteDatabase } from 'expo-sqlite';
import { forgetInstall, loadInstall, saveInstall } from '../data/repo';
import type { CircleView } from '../domain/circles';
import { checkReply, type AiReply, type AiRequest } from '../domain/ai';

/**
 * Talks to the Return service, which holds the AI key. The app only has a random token
 * for this install. It is not linked to a name, and “Delete everything” removes it.
 */
export const COMPANION_URL: string | undefined = process.env.EXPO_PUBLIC_RETURN_AI_URL?.replace(/\/$/, '') || undefined;

export type ServiceAnswer = { ok: true; reply: AiReply } | { ok: false; notice: string };

const NOTICE: Record<string, string> = {
  day: 'That was today’s last question to the service. This answer comes from your phone.',
  slow: 'The service needs a short break. This answer comes from your phone.',
  month: 'The service has reached its limit for this month. This answer comes from your phone.',
};
const OTHERWISE = 'The service did not give a good answer. This one comes from your phone.';

export async function call(path: string, method: string, token: string | null, body?: unknown, ms = 30_000): Promise<Response> {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), ms);
  try {
    return await fetch(`${COMPANION_URL}${path}`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body), signal: stop.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function installToken(db: SQLiteDatabase): Promise<string | null> {
  const known = await loadInstall(db);
  if (known) return known;
  const res = await call('/install', 'POST', null, {}, 10_000);
  const token = res.ok ? ((await res.json()) as { token?: unknown }).token : null;
  if (typeof token !== 'string') return null;
  await saveInstall(db, token);
  return token;
}

export async function askService(db: SQLiteDatabase, request: AiRequest): Promise<ServiceAnswer> {
  if (!COMPANION_URL) return { ok: false, notice: OTHERWISE };
  try {
    let token = await installToken(db);
    let res = await call('/companion', 'POST', token, request);
    if (res.status === 401) {
      // The service no longer knows this install. Join again once.
      await forgetInstall(db);
      token = await installToken(db);
      res = await call('/companion', 'POST', token, request);
    }
    const data = (await res.json()) as { error?: string };
    if (!res.ok) return { ok: false, notice: NOTICE[data.error ?? ''] ?? OTHERWISE };
    // Checked again here: the phone does not rely on the service being right.
    const checked = checkReply({ ...data, text: (data as { text?: string }).text || '…' }, request);
    return checked.ok ? { ok: true, reply: checked.reply } : { ok: false, notice: OTHERWISE };
  } catch {
    return { ok: false, notice: 'No connection to the service. This answer comes from your phone.' };
  }
}

/** Ask the service to forget this install. The phone forgets it either way. */
/** One request about circles. Returns null when there is no connection, or a short reason. */
export async function askCircles(db: SQLiteDatabase, path: string, body?: unknown): Promise<{ circles: CircleView[] } | { error: string }> {
  if (!COMPANION_URL) return { error: 'off' };
  try {
    const token = await installToken(db);
    if (!token) return { error: 'day' };
    const res = await call(`/circles${path}`, body === undefined ? 'GET' : 'POST', token, body, 12_000);
    const data = (await res.json()) as { circles?: CircleView[]; error?: string };
    if (res.status === 401) await forgetInstall(db);
    return res.ok && data.circles ? { circles: data.circles } : { error: data.error ?? 'other' };
  } catch {
    return { error: 'offline' };
  }
}

export async function leaveService(db: SQLiteDatabase): Promise<void> {
  const token = await loadInstall(db);
  if (token && COMPANION_URL) await call('/install', 'DELETE', token, undefined, 5000).catch(() => undefined);
  await forgetInstall(db);
}
