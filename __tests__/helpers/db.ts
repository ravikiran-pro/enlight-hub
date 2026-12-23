import { DatabaseSync } from 'node:sqlite';
import type { SQLiteDatabase } from 'expo-sqlite';
import { migrate } from '../../src/data/db';

/** A real SQLite database in memory with the same calls the app uses from expo-sqlite. */
export function openTestDb(): SQLiteDatabase {
  const raw = new DatabaseSync(':memory:');
  type P = Parameters<ReturnType<typeof raw.prepare>['all']>;
  const api = {
    execAsync: async (sql: string) => { raw.exec(sql); },
    runAsync: async (sql: string, params: unknown[] = []) => raw.prepare(sql).run(...(params as P)),
    getAllAsync: async (sql: string, params: unknown[] = []) => raw.prepare(sql).all(...(params as P)),
    getFirstAsync: async (sql: string, params: unknown[] = []) => raw.prepare(sql).get(...(params as P)) ?? null,
    withTransactionAsync: async (task: () => Promise<void>) => {
      raw.exec('BEGIN');
      try { await task(); raw.exec('COMMIT'); } catch (e) { raw.exec('ROLLBACK'); throw e; }
    },
  };
  return api as unknown as SQLiteDatabase;
}

export async function migratedDb(): Promise<SQLiteDatabase> {
  const db = openTestDb();
  await migrate(db);
  return db;
}
