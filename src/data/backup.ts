import type { SQLiteDatabase } from 'expo-sqlite';
import { MIGRATIONS, TABLES } from './db';

/** The file format of an export. Raise this only when older files can no longer be read. */
const FORMAT = 1;

export const SCHEMA = MIGRATIONS[MIGRATIONS.length - 1]!.version;

/** Settings that never go into a file and are never read from one. */
const PHONE_ONLY = ['install', 'circle', 'checks'];

type Rows = Array<Record<string, unknown>>;

export interface Backup {
  app: 'return';
  format: number;
  schema: number;
  exportedAt: string;
  tables: Record<string, Rows>;
}

/** Everything the person recorded, as plain JSON. Nothing is sent anywhere. */
export async function exportAll(db: SQLiteDatabase): Promise<string> {
  const tables: Record<string, Rows> = {};
  for (const name of TABLES) tables[name] = await db.getAllAsync(`SELECT * FROM ${name}`);
  // The service token belongs to this phone, and a file may be shared.
  // Recordings stay on this phone, so their list would point at nothing elsewhere.
  tables.voice_notes = [];
  tables.kv = tables.kv!.filter((r) => !PHONE_ONLY.includes(String(r.key)));
  const out: Backup = { app: 'return', format: FORMAT, schema: SCHEMA, exportedAt: new Date().toISOString(), tables };
  return JSON.stringify(out, null, 2);
}

export type ReadResult = { ok: true; backup: Backup; moments: number; sessions: number } | { ok: false; reason: string };

/** Check a file before touching anything. */
export function readBackup(text: string): ReadResult {
  let v: unknown;
  try {
    v = JSON.parse(text);
  } catch {
    return { ok: false, reason: 'This file could not be read. Choose a file that Return exported.' };
  }
  const b = v as Partial<Backup> | null;
  if (!b || b.app !== 'return' || typeof b.schema !== 'number' || typeof b.tables !== 'object' || b.tables === null) {
    return { ok: false, reason: 'This is not a Return export.' };
  }
  if ((b.format ?? 0) > FORMAT || b.schema > SCHEMA) return { ok: false, reason: 'This file comes from a newer version of Return. Update the app first.' };
  const count = (name: string) => (Array.isArray(b.tables![name]) ? b.tables![name]!.length : 0);
  return { ok: true, backup: b as Backup, moments: count('entries'), sessions: count('sessions') };
}

/**
 * Replace what is on this phone with the backup, all or nothing. Unknown tables and
 * columns are skipped. Agreement to share with AI is never restored: it is asked again.
 */
export async function restore(db: SQLiteDatabase, backup: Backup): Promise<void> {
  await db.withTransactionAsync(async () => {
    for (const name of TABLES) {
      await db.execAsync(`DELETE FROM ${name}`);
      const rows = backup.tables[name];
      if (!Array.isArray(rows) || name === 'voice_notes') continue;
      const known = (await db.getAllAsync<{ name: string }>(`PRAGMA table_info(${name})`)).map((c) => c.name);
      for (const row of rows) {
        if (!row || typeof row !== 'object') throw new Error(`Bad row in ${name}`);
        if (name === 'kv' && (row.key === 'consent' || PHONE_ONLY.includes(String(row.key)))) continue;
        const cols = known.filter((c) => c in row);
        if (cols.length === 0) continue;
        const values = cols.map((c) => {
          const cell = row[c];
          return typeof cell === 'string' || typeof cell === 'number' ? cell : cell === null ? null : JSON.stringify(cell);
        });
        await db.runAsync(`INSERT INTO ${name} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`, values);
      }
    }
  });
}

/** Delete originals and everything derived from them. */
export async function deleteEverything(db: SQLiteDatabase): Promise<void> {
  await db.withTransactionAsync(async () => {
    for (const name of TABLES) await db.execAsync(`DELETE FROM ${name}`);
  });
}
