import { emptyProfile } from '../src/domain/onboarding';
import { PRACTICES, getPractice } from '../src/domain/practices';
import { afterStopping, describeLength, newSession, stageAt } from '../src/domain/session';
import { SITUATIONS } from '../src/domain/situations';
import { chooseToday } from '../src/domain/today';
import type { StopReason } from '../src/domain/types';
import * as repo from '../src/data/repo';
import { newEntry } from '../src/domain/entry';
import { migratedDb } from './helpers/db';

const NOW = Date.UTC(2026, 11, 20, 12);

describe('the library', () => {
  it('can be reached by situation, and every link leads to a real practice', () => {
    const listed = new Set(SITUATIONS.flatMap((s) => s.practiceIds));
    for (const id of listed) expect(getPractice(id)).toBeDefined();
    expect(PRACTICES.filter((p) => !listed.has(p.id)).map((p) => p.id)).toEqual([]);
    for (const p of PRACTICES) if (p.insteadId) expect(getPractice(p.insteadId)).toBeDefined();
  });
  it('gives body and breath practices something gentler to switch to', () => {
    for (const id of ['body-scan', 'breathing', 'silent-sitting']) expect(getPractice(id)?.insteadId).toBeTruthy();
  });
  it('moves the guidance on as time passes', () => {
    const p = getPractice('effort-non-forcing')!;
    expect(stageAt(p, 0, 120)).toMatch(/on purpose/);
    expect(stageAt(p, 60, 120)).toMatch(/stop steering/);
    expect(stageAt(getPractice('boredom')!, 10, 60)).toBeNull();
  });
});

describe('stopping early', () => {
  const stop = (stopReason: StopReason) => newSession({ id: 's', practiceId: 'silent-sitting', startedAt: NOW, endedAt: NOW, plannedSec: 1800, actualSec: 420, status: 'stopped_early', stopReason });
  const next = (r: StopReason) => chooseToday({ profile: emptyProfile(), entries: [], decisions: [], recentPracticeIds: ['silent-sitting'], lastSession: stop(r), now: NOW + 1000 });
  it('leads somewhere different for each reason', () => {
    expect(next('restless').practice.id).toBe('stillness');
    expect(next('discomfort').practice.id).toBe('sound-silence');
    expect(next('sleepy').practice.id).toBe('walking');
    expect(next('interrupted').practice.id).toBe('silent-sitting');
    expect(next('other').practice.id).toBe('first-reading');
  });
  it('stops mattering after two days, and is described plainly', () => {
    expect(chooseToday({ profile: emptyProfile(), entries: [], decisions: [], recentPracticeIds: [], lastSession: stop('restless'), now: NOW + 3 * 86_400_000 }).practice.id).toBe('first-reading');
    expect(describeLength(stop('restless'))).toBe('7 min of 30 min');
    expect(afterStopping({ ...stop('restless'), status: 'completed' })).toBeNull();
  });
});

describe('an interrupted practice', () => {
  it('is saved when it starts and updated, never duplicated', async () => {
    const db = await migratedDb();
    const s = newSession({ id: 's1', practiceId: 'stillness', startedAt: 1, plannedSec: 60 });
    await repo.saveSession(db, s);
    await repo.saveSession(db, { ...s, actualSec: 30, taps: 2, labels: ['Fear'] });
    expect(await repo.listSessions(db)).toEqual([{ ...s, actualSec: 30, taps: 2, labels: ['Fear'] }]);
    await repo.deleteSession(db, 's1');
    expect(await repo.listSessions(db)).toEqual([]);
  });
  it('keeps body marks on the moment', async () => {
    const db = await migratedDb();
    await repo.insertEntry(db, newEntry({ id: 'b', kind: 'daily', createdAt: 1, dayKey: 'd', bodyMarks: { shoulders: 'tense' } }));
    expect((await repo.listEntries(db))[0]!.bodyMarks).toEqual({ shoulders: 'tense' });
  });
});
