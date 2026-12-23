import { deleteEverything, exportAll, readBackup, restore, type Backup } from '../src/data/backup';
import { TABLES } from '../src/data/db';
import * as repo from '../src/data/repo';
import { newEntry } from '../src/domain/entry';
import { newSession } from '../src/domain/session';
import { trialSummary } from '../src/domain/summary';
import { migratedDb } from './helpers/db';

const moment = newEntry({ id: 'a', kind: 'incident', createdAt: 5, dayKey: '2026-12-23', situation: 'அம்மா called', action: 'scrolled', tags: ['family'], noticedWhen: 'after', prompted: false });

async function filled() {
  const db = await migratedDb();
  await repo.insertEntry(db, moment);
  await repo.saveSession(db, newSession({ id: 's', practiceId: 'boredom', startedAt: 1, endedAt: 2, status: 'completed' }));
  await repo.saveProfile(db, { ...(await repo.loadProfile(db)), onboardedAt: 9, focusText: 'mine' });
  await repo.saveConsent(db, { aiSharing: true, phoneUsage: false, memory: true });
  return db;
}
const parsed = (text: string): Backup => {
  const r = readBackup(text);
  if (!r.ok) throw new Error(r.reason);
  return r.backup;
};

describe('export and restore', () => {
  it('covers every table in the database', async () => {
    const db = await migratedDb();
    const all = (await db.getAllAsync<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")).map((r) => r.name);
    expect(all.sort()).toEqual([...TABLES].sort());
  });
  it('gives back the same data on another phone', async () => {
    const text = await exportAll(await filled());
    const other = await migratedDb();
    await repo.insertEntry(other, { ...moment, id: 'old' });
    await restore(other, parsed(text));
    expect(await repo.listEntries(other)).toEqual([moment]);
    expect(await repo.listSessions(other)).toHaveLength(1);
    expect((await repo.loadProfile(other)).focusText).toBe('mine');
  });
  it('asks again before anything is shared with AI', async () => {
    const other = await migratedDb();
    await restore(other, parsed(await exportAll(await filled())));
    expect((await repo.loadConsent(other)).aiSharing).toBe(false);
  });
  it('changes nothing when the file is damaged', async () => {
    const db = await filled();
    const bad = parsed(await exportAll(db));
    bad.tables.sessions = [{ id: 'x' }]; // required columns are missing
    await expect(restore(db, bad)).rejects.toThrow();
    expect(await repo.listEntries(db)).toEqual([moment]);
    expect(await repo.listSessions(db)).toHaveLength(1);
  });
  it('refuses other files and newer versions, and ignores unknown columns', async () => {
    expect(readBackup('hello').ok).toBe(false);
    expect(readBackup('{"tables":{}}').ok).toBe(false);
    expect(readBackup(JSON.stringify({ app: 'return', format: 1, schema: 999, tables: {} })).ok).toBe(false);
    const db = await migratedDb();
    const b = parsed(await exportAll(await filled()));
    b.tables.entries = b.tables.entries!.map((r) => ({ ...r, 'x); DROP TABLE entries; --': 1 }));
    await restore(db, b);
    expect(await repo.listEntries(db)).toEqual([moment]);
  });
  it('leaves every table empty after deleting', async () => {
    const db = await filled();
    await deleteEverything(db);
    for (const name of TABLES) expect(await db.getAllAsync(`SELECT * FROM ${name}`)).toEqual([]);
  });
});

describe('the summary a tester can share', () => {
  it('has counts and none of their words', () => {
    const text = trialSummary({ entries: [moment, { ...moment, id: 'b', sample: true }], sessions: [newSession({ id: 's', practiceId: 'boredom', startedAt: 1, endedAt: 2, status: 'completed', note: 'private words' })], cues: [], dayChecks: [], experiments: [{ id: 'x', defId: 'fade-14', situation: 'my secret', intention: 'stop', practiceId: 'boredom', startDay: '2026-12-20', status: 'running', fadeAgreed: null, pausedOn: null, pausedDays: 0, createdAt: 1 }], now: 10, practiceTitle: () => 'A practice' }).join('\n');
    expect(text).toContain('Moments: 1');
    for (const secret of ['அம்மா', 'scrolled', 'private words', 'my secret', '2026-12', 'family']) expect(text).not.toContain(secret);
  });
});
