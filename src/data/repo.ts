import type { SQLiteDatabase } from 'expo-sqlite';
import { emptyProfile } from '../domain/onboarding';
import type {
  ChatMessage,
  Consent,
  Entry,
  PatternDecision,
  PracticeSession,
  Profile,
  ReminderSettings,
  LinkStatus,
} from '../domain/types';

/* ---------- key/value settings ---------- */

async function getKV<T>(db: SQLiteDatabase, key: string, fallback: T): Promise<T> {
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM kv WHERE key = ?', [key]);
  if (!row) return fallback;
  try {
    return { ...fallback, ...(JSON.parse(row.value) as object) } as T;
  } catch {
    return fallback;
  }
}

async function setKV(db: SQLiteDatabase, key: string, value: unknown): Promise<void> {
  await db.runAsync(
    'INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    [key, JSON.stringify(value)],
  );
}

export const DEFAULT_REMINDERS: ReminderSettings = {
  window: { startMinute: 8 * 60, lengthMinute: 14 * 60 },
  quiet: { startMinute: 22 * 60, endMinute: 7 * 60 },
  frequency: 'normal',
  enabled: true,
  discreetPreviews: true,
  vibrate: true,
  pauseAll: false,
};

export const DEFAULT_CONSENT: Consent = { aiSharing: false, phoneUsage: false, memory: false };

export const loadProfile = (db: SQLiteDatabase) => getKV<Profile>(db, 'profile', emptyProfile());
export const saveProfile = (db: SQLiteDatabase, p: Profile) => setKV(db, 'profile', p);
export const loadReminders = (db: SQLiteDatabase) => getKV<ReminderSettings>(db, 'reminders', DEFAULT_REMINDERS);
export const saveReminders = (db: SQLiteDatabase, r: ReminderSettings) => setKV(db, 'reminders', r);
export const loadConsent = (db: SQLiteDatabase) => getKV<Consent>(db, 'consent', DEFAULT_CONSENT);
export const saveConsent = (db: SQLiteDatabase, c: Consent) => setKV(db, 'consent', c);
export const loadSampleMode = async (db: SQLiteDatabase) =>
  (await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM entries WHERE is_sample = 1'))?.n ?? 0;

/* ---------- entries ---------- */

interface EntryRow {
  id: string;
  kind: Entry['kind'];
  created_at: number;
  day_key: string;
  situation: string;
  feeling: string;
  thought: string;
  action: string;
  consequence: string;
  intention: string;
  tags: string;
  source: Entry['source'];
  practice_id: string | null;
  usefulness: number | null;
  difficulty: number | null;
  deleted: number;
  is_sample: number;
  planned: number;
}

function toEntry(r: EntryRow): Entry {
  return {
    id: r.id,
    kind: r.kind,
    createdAt: r.created_at,
    dayKey: r.day_key,
    situation: r.situation,
    feeling: r.feeling,
    thought: r.thought,
    action: r.action,
    consequence: r.consequence,
    intention: r.intention,
    tags: safeArray(r.tags),
    source: r.source,
    practiceId: r.practice_id,
    usefulness: r.usefulness,
    difficulty: r.difficulty,
    deleted: r.deleted === 1,
    sample: r.is_sample === 1,
    planned: r.planned === 1,
  };
}

function safeArray(raw: string): string[] {
  try {
    const v = JSON.parse(raw);
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export async function insertEntry(db: SQLiteDatabase, e: Entry): Promise<void> {
  await db.runAsync(
    `INSERT INTO entries (id, kind, created_at, day_key, situation, feeling, thought, action, consequence,
       intention, tags, source, practice_id, usefulness, difficulty, deleted, is_sample, planned)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      e.id, e.kind, e.createdAt, e.dayKey, e.situation, e.feeling, e.thought, e.action, e.consequence,
      e.intention, JSON.stringify(e.tags), e.source, e.practiceId, e.usefulness, e.difficulty,
      e.deleted ? 1 : 0, e.sample ? 1 : 0, e.planned ? 1 : 0,
    ],
  );
}

export async function listEntries(db: SQLiteDatabase): Promise<Entry[]> {
  const rows = await db.getAllAsync<EntryRow>('SELECT * FROM entries WHERE deleted = 0 ORDER BY created_at DESC');
  return rows.map(toEntry);
}

/** Shown in place of a guide reply that used a moment the person later deleted. */
export const REMOVED_REPLY = 'This reply was removed because it used a moment you deleted.';

/**
 * Deleting an entry removes it from every view, count and pattern on the next read.
 * Guide replies that repeated it are cleared too, so a deleted detail cannot reappear.
 */
export async function deleteEntry(db: SQLiteDatabase, id: string): Promise<void> {
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM entries WHERE id = ?', [id]);
    const rows = await db.getAllAsync<{ id: string; entry_ids: string; source_ids: string }>(
      "SELECT id, entry_ids, source_ids FROM messages WHERE role = 'companion'",
    );
    for (const r of rows) {
      const used = safeArray(r.entry_ids);
      // Replies saved before entry ids were recorded: clear them if they quoted any pattern.
      const legacy = used.length === 0 && safeArray(r.source_ids).some((s) => s.includes('->'));
      if (used.includes(id) || legacy) {
        await db.runAsync("UPDATE messages SET content = ?, source_ids = '[]', entry_ids = '[]' WHERE id = ?", [REMOVED_REPLY, r.id]);
      }
    }
  });
}

export async function updateEntryRatings(
  db: SQLiteDatabase,
  id: string,
  usefulness: number | null,
  difficulty: number | null,
): Promise<void> {
  await db.runAsync('UPDATE entries SET usefulness = ?, difficulty = ? WHERE id = ?', [usefulness, difficulty, id]);
}

export async function removeSampleEntries(db: SQLiteDatabase): Promise<void> {
  await db.runAsync('DELETE FROM entries WHERE is_sample = 1');
  await db.runAsync("DELETE FROM sessions WHERE id LIKE 'sample-%'");
  await db.runAsync("DELETE FROM decisions WHERE key LIKE 'sample-%'");
}

/* ---------- sessions ---------- */

interface SessionRow {
  id: string;
  practice_id: string;
  started_at: number;
  ended_at: number;
  planned_sec: number;
  actual_sec: number;
  status: PracticeSession['status'];
  note: string;
  star: number;
  urge_before: number | null;
  urge_after: number | null;
}

export async function insertSession(db: SQLiteDatabase, s: PracticeSession): Promise<void> {
  await db.runAsync(
    `INSERT INTO sessions (id, practice_id, started_at, ended_at, planned_sec, actual_sec, status, note, star, urge_before, urge_after)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [s.id, s.practiceId, s.startedAt, s.endedAt, s.plannedSec, s.actualSec, s.status, s.note, s.star ? 1 : 0, s.urgeBefore, s.urgeAfter],
  );
}

export async function listSessions(db: SQLiteDatabase): Promise<PracticeSession[]> {
  const rows = await db.getAllAsync<SessionRow>('SELECT * FROM sessions ORDER BY ended_at DESC');
  return rows.map((r) => ({
    id: r.id,
    practiceId: r.practice_id,
    startedAt: r.started_at,
    endedAt: r.ended_at,
    plannedSec: r.planned_sec,
    actualSec: r.actual_sec,
    status: r.status,
    note: r.note,
    star: r.star === 1,
    urgeBefore: r.urge_before,
    urgeAfter: r.urge_after,
  }));
}

/* ---------- pattern decisions ---------- */

export async function setDecision(db: SQLiteDatabase, key: string, status: LinkStatus): Promise<void> {
  await db.runAsync(
    'INSERT INTO decisions (key, status, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET status = excluded.status, updated_at = excluded.updated_at',
    [key, status, Date.now()],
  );
}

export async function listDecisions(db: SQLiteDatabase): Promise<PatternDecision[]> {
  const rows = await db.getAllAsync<{ key: string; status: LinkStatus; updated_at: number }>('SELECT * FROM decisions');
  return rows.map((r) => ({ key: r.key, status: r.status, updatedAt: r.updated_at }));
}

/* ---------- chat ---------- */

export async function insertMessage(db: SQLiteDatabase, m: ChatMessage): Promise<void> {
  await db.runAsync(
    'INSERT INTO messages (id, role, content, created_at, source_ids, entry_ids) VALUES (?, ?, ?, ?, ?, ?)',
    [m.id, m.role, m.content, m.createdAt, JSON.stringify(m.sourceIds), JSON.stringify(m.entryIds)],
  );
}

export async function listMessages(db: SQLiteDatabase, limit = 60): Promise<ChatMessage[]> {
  const rows = await db.getAllAsync<{ id: string; role: ChatMessage['role']; content: string; created_at: number; source_ids: string; entry_ids: string }>(
    'SELECT * FROM messages ORDER BY created_at DESC LIMIT ?',
    [limit],
  );
  return rows
    .reverse()
    .map((r) => ({ id: r.id, role: r.role, content: r.content, createdAt: r.created_at, sourceIds: safeArray(r.source_ids), entryIds: safeArray(r.entry_ids) }));
}

/* ---------- export and full deletion ---------- */

/** Everything the person recorded, as plain JSON. Nothing is sent anywhere. */
export async function exportAll(db: SQLiteDatabase): Promise<string> {
  const entries = await listEntries(db);
  const sessions = await listSessions(db);
  const decisions = await listDecisions(db);
  const messages = await listMessages(db, -1);
  const profile = await loadProfile(db);
  const reminders = await loadReminders(db);
  const consent = await loadConsent(db);
  return JSON.stringify(
    { exportedAt: new Date().toISOString(), profile, reminders, consent, entries, sessions, decisions, messages },
    null,
    2,
  );
}

/** Delete originals and everything derived from them: entries, sessions, decisions, chat and settings. */
export async function deleteEverything(db: SQLiteDatabase): Promise<void> {
  await db.withTransactionAsync(async () => {
    await db.execAsync('DELETE FROM entries; DELETE FROM sessions; DELETE FROM decisions; DELETE FROM messages; DELETE FROM kv;');
  });
}
