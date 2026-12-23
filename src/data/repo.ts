import type { SQLiteDatabase } from 'expo-sqlite';
import type { Routine, RoutineStep } from '../domain/routines';
import { dateKey } from '../domain/time';
import type { UsageTotal } from '../domain/usage';
import type { MemoryFact } from '../domain/ai-request';
import type { Retreat } from '../domain/retreat';
import type { CheckResults } from '../domain/phone-check';
import type { Experiment } from '../domain/experiments';
import { emptyProfile } from '../domain/onboarding';
import type {
  ChatMessage,
  Consent,
  CueEvent,
  DayCheck,
  Entry,
  PatternDecision,
  PracticeSession,
  Profile,
  ReminderSettings,
  ReviewView,
  Revisit,
  VoiceNote,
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
  chime: true,
  pauseAll: false,
  weekdays: [0, 1, 2, 3, 4, 5, 6],
  timing: 'varied',
  fixedTimes: [10 * 60, 15 * 60, 19 * 60],
  evening: true,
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

type Cell = string | number | null;
type Row = Record<string, Cell>;

const bool = (v: Cell | undefined): boolean | null => (v === null || v === undefined ? null : v === 1);
const bit = (v: boolean | null): number | null => (v === null ? null : v ? 1 : 0);

function safeArray<T extends string = string>(raw: Cell | undefined): T[] {
  try {
    const v = JSON.parse(String(raw));
    return Array.isArray(v) ? v.filter((x): x is T => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function safeObject<T extends object>(raw: Cell | undefined): T {
  try {
    const v: unknown = JSON.parse(String(raw));
    return (v && typeof v === 'object' && !Array.isArray(v) ? v : {}) as T;
  } catch {
    return {} as T;
  }
}

/** Insert or replace one row. Column names come from this file only, never from input. */
async function put(db: SQLiteDatabase, table: string, row: Row): Promise<void> {
  const cols = Object.keys(row);
  await db.runAsync(
    `INSERT OR REPLACE INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`,
    cols.map((c) => row[c] ?? null),
  );
}

function toEntry(r: Row): Entry {
  return {
    id: r.id as string,
    kind: r.kind as Entry['kind'],
    createdAt: r.created_at as number,
    dayKey: r.day_key as string,
    situation: r.situation as string,
    feeling: r.feeling as string,
    thought: r.thought as string,
    action: r.action as string,
    consequence: r.consequence as string,
    intention: r.intention as string,
    tags: safeArray(r.tags),
    source: r.source as Entry['source'],
    practiceId: r.practice_id as string | null,
    usefulness: r.usefulness as number | null,
    difficulty: r.difficulty as number | null,
    deleted: r.deleted === 1,
    sample: r.is_sample === 1,
    planned: r.planned === 1,
    nextStep: r.next_step as Entry['nextStep'],
    nextPlace: r.next_place as string,
    noticedWhen: r.noticed_when as Entry['noticedWhen'],
    prompted: bool(r.prompted),
    mutedTags: safeArray(r.muted_tags),
    bodyMarks: safeObject(r.body_marks),
    partOrder: safeArray(r.part_order),
    editedAt: r.edited_at as number | null,
  };
}

function fromEntry(e: Entry): Row {
  return {
    id: e.id,
    kind: e.kind,
    created_at: e.createdAt,
    day_key: e.dayKey,
    situation: e.situation,
    feeling: e.feeling,
    thought: e.thought,
    action: e.action,
    consequence: e.consequence,
    intention: e.intention,
    tags: JSON.stringify(e.tags),
    source: e.source,
    practice_id: e.practiceId,
    usefulness: e.usefulness,
    difficulty: e.difficulty,
    deleted: bit(e.deleted),
    is_sample: bit(e.sample),
    planned: bit(e.planned),
    next_step: e.nextStep,
    next_place: e.nextPlace,
    noticed_when: e.noticedWhen,
    prompted: bit(e.prompted),
    muted_tags: JSON.stringify(e.mutedTags),
    body_marks: JSON.stringify(e.bodyMarks),
    part_order: JSON.stringify(e.partOrder),
    edited_at: e.editedAt,
  };
}

export const insertEntry = (db: SQLiteDatabase, e: Entry) => put(db, 'entries', fromEntry(e));

/**
 * Change a moment. Guide replies that used the old wording are cleared, because
 * they would otherwise keep describing something the person has corrected.
 */
export async function updateEntry(db: SQLiteDatabase, e: Entry, now = Date.now()): Promise<void> {
  await db.withTransactionAsync(async () => {
    await put(db, 'entries', fromEntry({ ...e, editedAt: now }));
    await clearRepliesUsing(db, e.id, EDITED_REPLY);
  });
}

export async function listEntries(db: SQLiteDatabase): Promise<Entry[]> {
  const rows = await db.getAllAsync<Row>('SELECT * FROM entries WHERE deleted = 0 ORDER BY created_at DESC');
  return rows.map(toEntry);
}

/** Shown in place of a guide reply that used a moment the person later deleted. */
export const REMOVED_REPLY = 'This reply was removed because it used a moment you deleted.';
export const CORRECTED_REPLY = 'This reply was removed because you corrected the pattern it used.';
export const EDITED_REPLY = 'This reply was removed because you changed a moment it used.';

/**
 * Deleting an entry removes it from every view, count and pattern on the next read.
 * Guide replies that repeated it are cleared too, so a deleted detail cannot reappear.
 */
export async function deleteEntry(db: SQLiteDatabase, id: string): Promise<void> {
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM entries WHERE id = ?', [id]);
    await db.runAsync('DELETE FROM voice_notes WHERE entry_id = ?', [id]);
    await clearRepliesUsing(db, id, REMOVED_REPLY);
  });
}

async function clearRepliesUsing(db: SQLiteDatabase, entryId: string, notice: string): Promise<void> {
  const rows = await db.getAllAsync<Row>("SELECT id, entry_ids, source_ids FROM messages WHERE role = 'companion'");
  for (const r of rows) {
    const used = safeArray(r.entry_ids);
    // Replies saved before entry ids were recorded: clear them if they quoted any pattern.
    const legacy = used.length === 0 && safeArray(r.source_ids).some((s) => s.includes('->'));
    if (used.includes(entryId) || legacy) {
      await db.runAsync("UPDATE messages SET content = ?, source_ids = '[]', entry_ids = '[]' WHERE id = ?", [notice, r.id as string]);
    }
  }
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

/** Saves a new session or updates the same one, so a running practice is never lost. */
export async function saveSession(db: SQLiteDatabase, s: PracticeSession): Promise<void> {
  await put(db, 'sessions', {
    id: s.id,
    practice_id: s.practiceId,
    started_at: s.startedAt,
    ended_at: s.endedAt,
    planned_sec: s.plannedSec,
    actual_sec: s.actualSec,
    status: s.status,
    note: s.note,
    star: bit(s.star),
    urge_before: s.urgeBefore,
    urge_after: s.urgeAfter,
    stop_reason: s.stopReason,
    taps: s.taps,
    labels: JSON.stringify(s.labels),
    carried: s.carried,
    approach: s.approach,
    strain: s.strain,
  });
}

export async function deleteSession(db: SQLiteDatabase, id: string): Promise<void> {
  await db.runAsync('DELETE FROM sessions WHERE id = ?', [id]);
}

/** Every session, newest first, including one that is still running. */
export async function listSessions(db: SQLiteDatabase): Promise<PracticeSession[]> {
  const rows = await db.getAllAsync<Row>('SELECT * FROM sessions ORDER BY ended_at DESC');
  return rows.map((r) => ({
    id: r.id as string,
    practiceId: r.practice_id as string,
    startedAt: r.started_at as number,
    endedAt: r.ended_at as number,
    plannedSec: r.planned_sec as number,
    actualSec: r.actual_sec as number,
    status: r.status as PracticeSession['status'],
    note: r.note as string,
    star: r.star === 1,
    urgeBefore: r.urge_before as number | null,
    urgeAfter: r.urge_after as number | null,
    stopReason: r.stop_reason as PracticeSession['stopReason'],
    taps: r.taps as number,
    labels: safeArray(r.labels),
    carried: r.carried as PracticeSession['carried'],
    approach: r.approach as PracticeSession['approach'],
    strain: r.strain as number | null,
  }));
}

/* ---------- one answer a day ---------- */

export async function saveDayCheck(db: SQLiteDatabase, d: DayCheck): Promise<void> {
  await put(db, 'day_checks', {
    day_key: d.dayKey,
    came_up: d.cameUp,
    intended: d.intended,
    did: d.did,
    noticed_when: d.noticedWhen,
    prompted: bit(d.prompted),
    followed_intention: bit(d.followedIntention),
    changed_on_purpose: bit(d.changedOnPurpose),
    burden: d.burden,
    trial_id: d.trialId,
    trial_day: d.trialDay,
    created_at: d.createdAt,
  });
}

export async function listDayChecks(db: SQLiteDatabase): Promise<DayCheck[]> {
  const rows = await db.getAllAsync<Row>('SELECT * FROM day_checks ORDER BY day_key DESC');
  return rows.map((r) => ({
    dayKey: r.day_key as string,
    cameUp: r.came_up as DayCheck['cameUp'],
    intended: r.intended as string,
    did: r.did as string,
    noticedWhen: r.noticed_when as DayCheck['noticedWhen'],
    prompted: bool(r.prompted),
    followedIntention: bool(r.followed_intention),
    changedOnPurpose: bool(r.changed_on_purpose),
    burden: r.burden as number | null,
    trialId: r.trial_id as string | null,
    trialDay: r.trial_day as number | null,
    createdAt: r.created_at as number,
  }));
}

/* ---------- experiments ---------- */

export async function saveExperiment(db: SQLiteDatabase, x: Experiment): Promise<void> {
  await put(db, 'experiments', {
    id: x.id,
    def_id: x.defId,
    situation: x.situation,
    intention: x.intention,
    practice_id: x.practiceId,
    start_day: x.startDay,
    status: x.status,
    fade_agreed: bit(x.fadeAgreed),
    paused_on: x.pausedOn,
    paused_days: x.pausedDays,
    created_at: x.createdAt,
  });
}

export async function listExperiments(db: SQLiteDatabase): Promise<Experiment[]> {
  const rows = await db.getAllAsync<Row>('SELECT * FROM experiments ORDER BY created_at DESC');
  return rows.map((r) => ({
    id: r.id as string,
    defId: r.def_id as string,
    situation: r.situation as string,
    intention: r.intention as string,
    practiceId: r.practice_id as string,
    startDay: r.start_day as string,
    status: r.status as Experiment['status'],
    fadeAgreed: bool(r.fade_agreed),
    pausedOn: r.paused_on as string | null,
    pausedDays: r.paused_days as number,
    createdAt: r.created_at as number,
  }));
}

/* ---------- cues ---------- */

/** Replace the cues that have not happened yet. Past cues and answers are kept. */
export async function replaceUpcomingCues(db: SQLiteDatabase, cues: CueEvent[], now: number): Promise<void> {
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM cue_events WHERE planned_at > ? AND answer IS NULL', [now]);
    for (const c of cues) {
      await db.runAsync('INSERT OR IGNORE INTO cue_events (id, planned_at, day_key, kind, practice_id) VALUES (?, ?, ?, ?, ?)', [
        c.id, c.plannedAt, c.dayKey, c.kind, c.practiceId,
      ]);
    }
  });
}

/** Safe to call twice: the lock-screen task and the open app may both hear the same tap. */
export async function answerCue(db: SQLiteDatabase, id: string, answer: NonNullable<CueEvent['answer']>, now = Date.now()): Promise<void> {
  await db.runAsync("UPDATE cue_events SET answer = ?, answered_at = ? WHERE id = ? AND (answer IS NULL OR answer IN ('later', 'opened'))", [answer, now, id]);
}

export async function listCueEvents(db: SQLiteDatabase): Promise<CueEvent[]> {
  const rows = await db.getAllAsync<Row>('SELECT * FROM cue_events ORDER BY planned_at DESC');
  return rows.map((r) => ({
    id: r.id as string,
    plannedAt: r.planned_at as number,
    dayKey: r.day_key as string,
    kind: r.kind as CueEvent['kind'],
    practiceId: r.practice_id as string,
    answer: r.answer as CueEvent['answer'],
    answeredAt: r.answered_at as number | null,
  }));
}

/* ---------- pattern decisions ---------- */

/**
 * Save what the person decided about a pattern. If they rejected or reworded it,
 * guide replies that repeated the old version are cleared.
 */
export async function saveDecision(db: SQLiteDatabase, d: PatternDecision): Promise<void> {
  const before = (await listDecisions(db)).find((x) => x.key === d.key);
  await db.withTransactionAsync(async () => {
    await put(db, 'decisions', { key: d.key, status: d.status, updated_at: d.updatedAt, wording: d.wording, exception_ids: JSON.stringify(d.exceptionIds), first_moment: d.firstMoment });
    if (d.status === 'rejected' || d.wording !== (before?.wording ?? '')) {
      const rows = await db.getAllAsync<Row>("SELECT id, source_ids FROM messages WHERE role = 'companion'");
      for (const r of rows) {
        if (safeArray(r.source_ids).includes(d.key)) {
          await db.runAsync("UPDATE messages SET content = ?, source_ids = '[]', entry_ids = '[]' WHERE id = ?", [CORRECTED_REPLY, r.id as string]);
        }
      }
    }
  });
}

export async function listDecisions(db: SQLiteDatabase): Promise<PatternDecision[]> {
  const rows = await db.getAllAsync<Row>('SELECT * FROM decisions');
  return rows.map((r) => ({
    key: r.key as string,
    status: r.status as LinkStatus,
    updatedAt: r.updated_at as number,
    wording: r.wording as string,
    exceptionIds: safeArray(r.exception_ids),
    firstMoment: r.first_moment as PatternDecision['firstMoment'],
  }));
}

export async function saveReviewView(db: SQLiteDatabase, v: ReviewView): Promise<void> {
  await put(db, 'review_views', { week_key: v.weekKey, version: v.version, practice_id: v.practiceId, changed: v.changed, created_at: v.createdAt });
}

export async function listReviewViews(db: SQLiteDatabase): Promise<ReviewView[]> {
  const rows = await db.getAllAsync<Row>('SELECT * FROM review_views ORDER BY week_key DESC');
  return rows.map((r) => ({
    weekKey: r.week_key as string,
    version: r.version as ReviewView['version'],
    practiceId: r.practice_id as string | null,
    changed: r.changed as ReviewView['changed'],
    createdAt: r.created_at as number,
  }));
}

export const saveRevisit = (db: SQLiteDatabase, r: Revisit) => put(db, 'revisits', { target_id: r.targetId, answer: r.answer, note: r.note, created_at: r.createdAt });

export async function listRevisits(db: SQLiteDatabase): Promise<Revisit[]> {
  const rows = await db.getAllAsync<Row>('SELECT * FROM revisits ORDER BY created_at DESC');
  return rows.map((r) => ({ targetId: r.target_id as string, answer: r.answer as Revisit['answer'], note: r.note as string, createdAt: r.created_at as number }));
}

/* ---------- sequences ---------- */

export const saveRoutine = (db: SQLiteDatabase, r: Routine) => put(db, 'routines', { id: r.id, name: r.name, steps: JSON.stringify(r.steps), created_at: r.createdAt });

export async function deleteRoutine(db: SQLiteDatabase, id: string): Promise<void> {
  await db.runAsync('DELETE FROM routines WHERE id = ?', [id]);
}

export async function listRoutines(db: SQLiteDatabase): Promise<Routine[]> {
  const rows = await db.getAllAsync<Row>('SELECT * FROM routines ORDER BY created_at');
  return rows.map((r) => {
    let steps: unknown = [];
    try { steps = JSON.parse(String(r.steps)); } catch { /* an unreadable sequence is shown empty */ }
    const ok = (s: unknown): s is RoutineStep => typeof s === 'object' && s !== null && typeof (s as RoutineStep).practiceId === 'string' && typeof (s as RoutineStep).seconds === 'number';
    return { id: r.id as string, name: r.name as string, steps: Array.isArray(steps) ? steps.filter(ok) : [], createdAt: r.created_at as number };
  });
}

/* ---------- time in apps ---------- */

/** Replace the totals of the days given. Anything older than 60 days is dropped. */
export async function saveUsage(db: SQLiteDatabase, rows: UsageTotal[]): Promise<void> {
  if (rows.length === 0) return;
  await db.withTransactionAsync(async () => {
    for (const day of new Set(rows.map((r) => r.dayKey))) await db.runAsync('DELETE FROM device_usage WHERE day_key = ?', [day]);
    for (const r of rows) await put(db, 'device_usage', { day_key: r.dayKey, app: r.app, label: r.label, minutes: r.minutes, opens: r.opens });
    await db.runAsync('DELETE FROM device_usage WHERE day_key < ?', [dateKey(new Date(Date.now() - 60 * 86_400_000))]);
  });
}

export async function clearUsage(db: SQLiteDatabase): Promise<void> {
  await db.runAsync('DELETE FROM device_usage');
}

export async function listUsage(db: SQLiteDatabase): Promise<UsageTotal[]> {
  const rows = await db.getAllAsync<Row>('SELECT * FROM device_usage ORDER BY day_key DESC, minutes DESC');
  return rows.map((r) => ({ dayKey: r.day_key as string, app: r.app as string, label: r.label as string, minutes: r.minutes as number, opens: r.opens as number }));
}

/* ---------- what the guide may remember, and the service token ---------- */

export const saveFact = (db: SQLiteDatabase, f: MemoryFact) => put(db, 'memory_facts', { id: f.id, text: f.text, created_at: f.createdAt });

export async function deleteFact(db: SQLiteDatabase, id: string): Promise<void> {
  await db.runAsync('DELETE FROM memory_facts WHERE id = ?', [id]);
}

export async function listFacts(db: SQLiteDatabase): Promise<MemoryFact[]> {
  const rows = await db.getAllAsync<Row>('SELECT * FROM memory_facts ORDER BY created_at');
  return rows.map((r) => ({ id: r.id as string, text: r.text as string, createdAt: r.created_at as number }));
}

export const loadInstall = async (db: SQLiteDatabase): Promise<string | null> => (await getKV<{ token: string | null }>(db, 'install', { token: null })).token;
export const saveInstall = (db: SQLiteDatabase, token: string) => setKV(db, 'install', { token });
export async function forgetInstall(db: SQLiteDatabase): Promise<void> {
  await db.runAsync("DELETE FROM kv WHERE key = 'install'");
}

/* ---------- answers from checking the phone ---------- */

export const loadChecks = async (db: SQLiteDatabase): Promise<CheckResults> => (await getKV<{ results: CheckResults }>(db, 'checks', { results: {} })).results;
export const saveChecks = (db: SQLiteDatabase, results: CheckResults) => setKV(db, 'checks', { results });

/* ---------- a quiet half day ---------- */

export const loadRetreat = async (db: SQLiteDatabase): Promise<Retreat | null> => (await getKV<{ now: Retreat | null }>(db, 'retreat', { now: null })).now;
export const saveRetreat = (db: SQLiteDatabase, r: Retreat | null) => setKV(db, 'retreat', { now: r });

/* ---------- spoken notes ---------- */

export const saveVoice = (db: SQLiteDatabase, v: VoiceNote) => put(db, 'voice_notes', { id: v.id, entry_id: v.entryId, file: v.file, seconds: v.seconds, created_at: v.createdAt });

export async function deleteVoiceNote(db: SQLiteDatabase, id: string): Promise<void> {
  await db.runAsync('DELETE FROM voice_notes WHERE id = ?', [id]);
}

export async function listVoices(db: SQLiteDatabase): Promise<VoiceNote[]> {
  const rows = await db.getAllAsync<Row>('SELECT * FROM voice_notes ORDER BY created_at');
  return rows.map((r) => ({ id: r.id as string, entryId: r.entry_id as string, file: r.file as string, seconds: r.seconds as number, createdAt: r.created_at as number }));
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
