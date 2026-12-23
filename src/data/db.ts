import type { SQLiteDatabase } from 'expo-sqlite';

/**
 * Local persistence. Everything the person records lives on the device in
 * SQLite. Migrations are numbered and applied once, in order, guarded by
 * PRAGMA user_version so reopening the app never repeats them.
 */
export const DB_NAME = 'return.db';

interface Migration {
  version: number;
  up: string;
}

export const MIGRATIONS: Migration[] = [
  {
    version: 1,
    up: `
      CREATE TABLE IF NOT EXISTS kv (
        key TEXT PRIMARY KEY NOT NULL,
        value TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS entries (
        id TEXT PRIMARY KEY NOT NULL,
        kind TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        day_key TEXT NOT NULL,
        situation TEXT NOT NULL DEFAULT '',
        feeling TEXT NOT NULL DEFAULT '',
        thought TEXT NOT NULL DEFAULT '',
        action TEXT NOT NULL DEFAULT '',
        consequence TEXT NOT NULL DEFAULT '',
        intention TEXT NOT NULL DEFAULT '',
        tags TEXT NOT NULL DEFAULT '[]',
        source TEXT NOT NULL DEFAULT 'user',
        practice_id TEXT,
        usefulness INTEGER,
        difficulty INTEGER,
        deleted INTEGER NOT NULL DEFAULT 0,
        is_sample INTEGER NOT NULL DEFAULT 0
      );
      CREATE INDEX IF NOT EXISTS entries_created ON entries(created_at);
      CREATE TABLE IF NOT EXISTS sessions (
        id TEXT PRIMARY KEY NOT NULL,
        practice_id TEXT NOT NULL,
        started_at INTEGER NOT NULL,
        ended_at INTEGER NOT NULL,
        planned_sec INTEGER NOT NULL,
        actual_sec INTEGER NOT NULL,
        status TEXT NOT NULL,
        note TEXT NOT NULL DEFAULT '',
        star INTEGER NOT NULL DEFAULT 0,
        urge_before INTEGER,
        urge_after INTEGER
      );
      CREATE TABLE IF NOT EXISTS decisions (
        key TEXT PRIMARY KEY NOT NULL,
        status TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS messages (
        id TEXT PRIMARY KEY NOT NULL,
        role TEXT NOT NULL,
        content TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        source_ids TEXT NOT NULL DEFAULT '[]'
      );
    `,
  },
  {
    // Module 1: planned moments, and which entries a guide reply used.
    version: 2,
    up: `
      ALTER TABLE entries ADD COLUMN planned INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE messages ADD COLUMN entry_ids TEXT NOT NULL DEFAULT '[]';
    `,
  },
  {
    // Module 5: what happened next, editing, and one answer a day.
    version: 3,
    up: `
      ALTER TABLE entries ADD COLUMN next_step TEXT;
      ALTER TABLE entries ADD COLUMN next_place TEXT NOT NULL DEFAULT '';
      ALTER TABLE entries ADD COLUMN noticed_when TEXT;
      ALTER TABLE entries ADD COLUMN prompted INTEGER;
      ALTER TABLE entries ADD COLUMN muted_tags TEXT NOT NULL DEFAULT '[]';
      ALTER TABLE entries ADD COLUMN part_order TEXT NOT NULL DEFAULT '[]';
      ALTER TABLE entries ADD COLUMN edited_at INTEGER;
      UPDATE entries SET noticed_when = 'before', situation = '' WHERE kind = 'return' AND situation = 'Noticed before the action';
      UPDATE entries SET noticed_when = 'during', situation = '' WHERE kind = 'return' AND situation = 'Noticed during the action';
      UPDATE entries SET noticed_when = 'after', situation = '' WHERE kind = 'return' AND situation = 'Noticed after the action';
      CREATE TABLE day_checks (
        day_key TEXT PRIMARY KEY NOT NULL,
        came_up TEXT NOT NULL,
        intended TEXT NOT NULL DEFAULT '',
        did TEXT NOT NULL DEFAULT '',
        noticed_when TEXT,
        prompted INTEGER,
        followed_intention INTEGER,
        changed_on_purpose INTEGER,
        burden INTEGER,
        trial_id TEXT,
        created_at INTEGER NOT NULL
      );
    `,
  },
  {
    // Module 3: which cues were planned and how they were answered.
    version: 4,
    up: `
      CREATE TABLE cue_events (
        id TEXT PRIMARY KEY NOT NULL,
        planned_at INTEGER NOT NULL,
        day_key TEXT NOT NULL,
        kind TEXT NOT NULL,
        practice_id TEXT NOT NULL,
        answer TEXT,
        answered_at INTEGER
      );
      CREATE INDEX cue_events_planned ON cue_events(planned_at);
    `,
  },
  {
    // Module 4: practices that can be resumed, reasons for stopping, and body marks.
    version: 5,
    up: `
      ALTER TABLE sessions ADD COLUMN stop_reason TEXT;
      ALTER TABLE sessions ADD COLUMN taps INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE sessions ADD COLUMN labels TEXT NOT NULL DEFAULT '[]';
      ALTER TABLE sessions ADD COLUMN carried TEXT;
      ALTER TABLE sessions ADD COLUMN approach TEXT;
      ALTER TABLE sessions ADD COLUMN strain INTEGER;
      ALTER TABLE entries ADD COLUMN body_marks TEXT NOT NULL DEFAULT '{}';
    `,
  },
  {
    // Module 6: experiments that run over several days.
    version: 6,
    up: `
      CREATE TABLE experiments (
        id TEXT PRIMARY KEY NOT NULL,
        def_id TEXT NOT NULL,
        situation TEXT NOT NULL,
        intention TEXT NOT NULL DEFAULT '',
        practice_id TEXT NOT NULL,
        start_day TEXT NOT NULL,
        status TEXT NOT NULL,
        fade_agreed INTEGER,
        paused_on TEXT,
        paused_days INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL
      );
      ALTER TABLE day_checks ADD COLUMN trial_day INTEGER;
    `,
  },
  {
    // Module 7: patterns in the person's own words, and which weekly review helped.
    version: 7,
    up: `
      ALTER TABLE decisions ADD COLUMN wording TEXT NOT NULL DEFAULT '';
      ALTER TABLE decisions ADD COLUMN exception_ids TEXT NOT NULL DEFAULT '[]';
      ALTER TABLE decisions ADD COLUMN first_moment TEXT;
      CREATE TABLE review_views (
        week_key TEXT PRIMARY KEY NOT NULL,
        version TEXT NOT NULL,
        practice_id TEXT,
        changed TEXT,
        created_at INTEGER NOT NULL
      );
    `,
  },
  {
    // Module 12: looking again at something found about a month ago.
    version: 8,
    up: `
      CREATE TABLE revisits (
        target_id TEXT PRIMARY KEY NOT NULL,
        answer TEXT NOT NULL,
        note TEXT NOT NULL DEFAULT '',
        created_at INTEGER NOT NULL
      );
    `,
  },
  {
    // Module 15: sequences of practices the person puts together.
    version: 9,
    up: `
      CREATE TABLE routines (
        id TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL,
        steps TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );
    `,
  },
  {
    // Module 13: one total per app and day, only when the person turned it on.
    version: 10,
    up: `
      CREATE TABLE device_usage (
        day_key TEXT NOT NULL,
        app TEXT NOT NULL,
        label TEXT NOT NULL,
        minutes INTEGER NOT NULL,
        opens INTEGER NOT NULL,
        PRIMARY KEY (day_key, app)
      );
    `,
  },
  {
    // Module 11: sentences the person said the guide may remember.
    version: 11,
    up: `
      CREATE TABLE memory_facts (
        id TEXT PRIMARY KEY NOT NULL,
        text TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );
    `,
  },
  {
    // Module 16: spoken notes. The recordings are files; this is only the list.
    version: 12,
    up: `
      CREATE TABLE voice_notes (
        id TEXT PRIMARY KEY NOT NULL,
        entry_id TEXT NOT NULL,
        file TEXT NOT NULL,
        seconds INTEGER NOT NULL,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX voice_notes_entry ON voice_notes (entry_id);
    `,
  },
];

/** Every table that holds the person's data. Export, restore and full deletion use this list. */
export const TABLES = ['kv', 'entries', 'sessions', 'decisions', 'messages', 'day_checks', 'cue_events', 'experiments', 'review_views', 'revisits', 'routines', 'device_usage', 'memory_facts', 'voice_notes'] as const;

export async function migrate(db: SQLiteDatabase): Promise<void> {
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  const current = row?.user_version ?? 0;
  for (const m of MIGRATIONS) {
    if (m.version <= current) continue;
    await db.withTransactionAsync(async () => {
      await db.execAsync(m.up);
      await db.execAsync(`PRAGMA user_version = ${m.version}`);
    });
  }
}
