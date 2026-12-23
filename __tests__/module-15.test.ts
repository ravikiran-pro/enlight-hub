import * as repo from '../src/data/repo';
import { PRACTICES, getPractice } from '../src/domain/practices';
import { STARTERS, changeLength, moveStep, stepFor, totalMinutes } from '../src/domain/routines';
import { stageAt } from '../src/domain/session';
import { SITUATIONS } from '../src/domain/situations';
import { migratedDb } from './helpers/db';

describe('attention practices', () => {
  it('can all be reached from Pause, once each practice exists', () => {
    const listed = new Set(SITUATIONS.flatMap((s) => s.practiceIds));
    for (const p of PRACTICES) expect(listed.has(p.id)).toBe(true);
    for (const id of listed) expect(getPractice(id)).toBeDefined();
  });
  it('moves attention through every place', () => {
    const p = getPractice('attention-switch')!;
    expect(new Set(Array.from({ length: 90 }, (_, s) => stageAt(p, s, 90))).size).toBe(6);
  });
  it('offers another way out of anything visual', () => {
    for (const p of PRACTICES.filter((x) => x.visual === 'edges')) expect(p.insteadId && p.care).toBeTruthy();
  });
});

describe('sequences', () => {
  it('starts from examples that exist', () => {
    for (const s of STARTERS) for (const x of s.steps) expect(stepFor(x.practiceId).seconds > 0).toBe(x.seconds > 0);
  });
  it('reorders and changes length within limits', () => {
    const [a, b] = [stepFor('boredom'), stepFor('next-action')];
    expect(moveStep([a, b], 0, 1)).toEqual([b, a]);
    expect(moveStep([a, b], 0, -1)).toEqual([a, b]);
    expect(changeLength(a, 1).seconds).toBe(90);
    expect(changeLength({ ...a, seconds: 30 }, -1).seconds).toBe(30);
    expect(changeLength({ ...a, seconds: 1800 }, 1).seconds).toBe(1800);
    expect(changeLength(b, 1)).toEqual(b);
    expect(totalMinutes({ steps: [a, b] })).toBe(2);
  });
  it('is stored, changed and deleted', async () => {
    const db = await migratedDb();
    const r = { id: 'r', name: 'காலை', steps: [stepFor('boredom')], createdAt: 1 };
    await repo.saveRoutine(db, r);
    await repo.saveRoutine(db, { ...r, name: 'Morning' });
    expect(await repo.listRoutines(db)).toEqual([{ ...r, name: 'Morning' }]);
    await repo.deleteRoutine(db, 'r');
    expect(await repo.listRoutines(db)).toEqual([]);
  });
});
