import { deleteEverything, exportAll } from '../src/data/backup';
import { newEntry, entryTitle } from '../src/domain/entry';
import { newSession } from '../src/domain/session';
import { buildWeeklyReview } from '../src/domain/review';
import { contextTags, derivePatterns, experimentFor } from '../src/domain/patterns';
import { sampleJourney } from '../src/domain/sample';
import type { Entry } from '../src/domain/types';
import * as repo from '../src/data/repo';
import { MIGRATIONS, migrate } from '../src/data/db';
import { migratedDb, openTestDb } from './helpers/db';

const at = (id: string, p: Partial<Entry>) => newEntry({ id, kind: 'incident', createdAt: 1000, dayKey: '2026-12-20', ...p });

describe('evidence that is not evidence', () => {
  const moments = [
    at('a', { situation: 'opened the feed', action: 'replied to her' }),
    at('b', { situation: 'watching reels', action: 'sent a message' }),
  ];
  const find = (es: Entry[], key: string) => derivePatterns(es, []).find((p) => p.key === key);

  it('does not count a typed screen-time total as an exception', () => {
    const log = at('m', { kind: 'screen_time', situation: 'Time on Instagram', action: 'Manual log: about 18 minutes' });
    expect(find([...moments, log], 'scroll->reply')).toMatchObject({ matchCount: 2, contextCount: 2, exceptionEntryIds: [] });
  });

  it('does not turn planned breaks into a pattern, but still lists them', () => {
    const planned = ['1', '2'].map((n) => at(`p${n}`, { situation: 'finished work', action: 'scrolled for 20 minutes', planned: true }));
    expect(derivePatterns(planned, [])).toEqual([]);
    const slips = ['3', '4'].map((n) => at(`s${n}`, { situation: 'stuck at work', action: 'scrolled' }));
    expect(find([...planned, ...slips], 'work->scroll')).toMatchObject({ matchCount: 2, contextCount: 2, plannedEntryIds: ['p1', 'p2'] });
  });

  it('never makes a theme out of a practice title', () => {
    const e = at('x', { kind: 'daily', practiceId: 'urge-observation', action: 'it faded' });
    expect(contextTags(e)).toEqual([]);
    expect(entryTitle({ ...e, action: '' })).toBe('Observe an urge');
  });
});

describe('the suggested experiment', () => {
  it('looks at what came before', () => {
    expect(experimentFor({ context: 'work', behaviour: 'scroll' })).toBe('next-action');
    expect(experimentFor({ context: 'reply', behaviour: 'scroll' })).toBe('after-send');
    expect(experimentFor({ context: 'bored', behaviour: 'scroll' })).toBe('urge-observation');
  });
});

describe('storage', () => {
  it('upgrades a version 1 database without losing entries', async () => {
    const db = openTestDb();
    await db.execAsync(MIGRATIONS[0]!.up);
    await db.execAsync('PRAGMA user_version = 1');
    await db.runAsync("INSERT INTO entries (id, kind, created_at, day_key, situation) VALUES ('old', 'incident', 1, '2026-12-01', 'before the update')", []);
    await migrate(db);
    await migrate(db);
    const [e] = await repo.listEntries(db);
    expect(e).toMatchObject({ id: 'old', situation: 'before the update', planned: false });
  });

  it('removes a deleted moment from the map, the review and any guide reply that used it', async () => {
    const db = await migratedDb();
    await repo.insertEntry(db, at('a', { situation: 'opened the feed', action: 'replied' }));
    await repo.insertEntry(db, at('b', { situation: 'reels', action: 'sent a message' }));
    const msg = { role: 'companion' as const, createdAt: 1 };
    await repo.insertMessage(db, { ...msg, id: 'c1', content: 'In 2 of the 2 entries…', sourceIds: ['scroll->reply'], entryIds: ['a', 'b'] });
    await repo.insertMessage(db, { ...msg, id: 'c2', content: 'A lesson only', sourceIds: ['return-intention'], entryIds: [] });
    await repo.insertMessage(db, { ...msg, id: 'c3', content: 'Old reply quoting a pattern', sourceIds: ['work->scroll'], entryIds: [] });
    await repo.deleteEntry(db, 'a');

    const entries = await repo.listEntries(db);
    expect(derivePatterns(entries, [])).toEqual([]);
    expect(buildWeeklyReview({ entries, sessions: [], decisions: [], now: 2000 })).toMatchObject({ entryCount: 1, pattern: null });
    const byId = Object.fromEntries((await repo.listMessages(db)).map((m) => [m.id, m]));
    expect(byId.c1).toMatchObject({ content: repo.REMOVED_REPLY, sourceIds: [], entryIds: [] });
    expect(byId.c2!.content).toBe('A lesson only');
    expect(byId.c3!.content).toBe(repo.REMOVED_REPLY);
  });

  it('exports every session and the settings', async () => {
    const db = await migratedDb();
    for (let i = 0; i < 510; i++) {
      await repo.saveSession(db, newSession({ id: `s${i}`, practiceId: 'boredom', startedAt: i, endedAt: i, status: 'completed' }));
    }
    await repo.saveReminders(db, { ...repo.DEFAULT_REMINDERS, pauseAll: true });
    const out = JSON.parse(await exportAll(db));
    expect(out.tables.sessions).toHaveLength(510);
    expect(out.tables.kv.find((r: { key: string }) => r.key === 'reminders').value).toContain('"pauseAll":true');
  });

  it('leaves nothing behind after deleting everything', async () => {
    const db = await migratedDb();
    for (const e of sampleJourney(Date.now(), 480)) await repo.insertEntry(db, e);
    await repo.saveProfile(db, { ...(await repo.loadProfile(db)), onboardedAt: 5 });
    await deleteEverything(db);
    expect(await repo.listEntries(db)).toEqual([]);
    expect((await repo.loadProfile(db)).onboardedAt).toBeNull();
  });
});
