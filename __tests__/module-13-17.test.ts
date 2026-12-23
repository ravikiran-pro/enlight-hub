import * as repo from '../src/data/repo';
import { newEntry } from '../src/domain/entry';
import { derivePatterns } from '../src/domain/patterns';
import { closePurpose, purposeEntry } from '../src/domain/purpose';
import { perHour, shortVisits, totals, type AppUse } from '../src/domain/usage';
import { dateKey } from '../src/domain/time';
import { migratedDb } from './helpers/db';

const M = 60_000;
const use = (app: string, from: number, to: number): AppUse => ({ app, label: app.toUpperCase(), start: from * M, end: to * M });

describe('time in apps', () => {
  it('adds up minutes and counts a quick return as the same visit', () => {
    const uses = [use('a', 0, 10), use('a', 10.2, 12), use('b', 20, 21), use('a', 60, 65)];
    expect(totals(uses, 'd')).toEqual([{ dayKey: 'd', app: 'a', label: 'A', minutes: 17, opens: 2 }, { dayKey: 'd', app: 'b', label: 'B', minutes: 1, opens: 1 }]);
  });
  it('splits a stretch over the hours it covers', () => {
    expect(perHour([use('a', 50, 70)], 0, 3)).toEqual([10, 10, 0]);
  });
  it('mentions many short looks only when there really are many', () => {
    const looks = (n: number) => Array.from({ length: n }, (_, i) => use('a', i * 10, i * 10 + 0.5));
    expect(shortVisits(looks(4))).toBeNull();
    expect(shortVisits(looks(6))).toEqual({ label: 'A', times: 6 });
  });
  it('replaces a day instead of adding to it, forgets old days, and can be cleared', async () => {
    const db = await migratedDb();
    const today = dateKey(new Date());
    const row = { dayKey: today, app: 'a', label: 'A', minutes: 5, opens: 1 };
    await repo.saveUsage(db, [{ ...row, dayKey: '2020-01-01' }, row, { ...row, app: 'b' }]);
    await repo.saveUsage(db, [{ ...row, minutes: 9 }]);
    expect(await repo.listUsage(db)).toEqual([{ ...row, minutes: 9 }]);
    await repo.clearUsage(db);
    expect(await repo.listUsage(db)).toEqual([]);
  });
});

describe('opening an app on purpose', () => {
  const e = purposeEntry({ id: 'o', now: 1, dayKey: 'd', app: 'Instagram', reason: 'answer Priya', minutes: 5 });
  it('is a choice, so it is not held against the person', () => {
    expect(e).toMatchObject({ planned: true, intention: 'answer Priya (5 min)' });
    expect(closePurpose(e, 'done')).toMatchObject({ planned: true, nextStep: 'returned' });
  });
  it('becomes an ordinary moment when it ran on', () => {
    expect(closePurpose(e, 'longer')).toMatchObject({ planned: false, nextStep: 'drifted' });
  });
  it('never turns typed or measured time into a pattern', () => {
    const log = (id: string) => newEntry({ id, kind: 'screen_time', createdAt: 1, dayKey: 'd', situation: 'work', action: 'scrolled' });
    expect(derivePatterns([log('a'), log('b')], [])).toEqual([]);
  });
});
