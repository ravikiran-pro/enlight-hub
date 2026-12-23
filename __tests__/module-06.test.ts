import { deleteEverything } from '../src/data/backup';
import { approachFor, compareApproaches, cueLimit, daysBetween, experimentDay, experimentResult, experimentToday, pause, resume, type Experiment } from '../src/domain/experiments';
import { newSession } from '../src/domain/session';
import { logicalDayKey } from '../src/domain/time';
import type { DayCheck } from '../src/domain/types';
import * as repo from '../src/data/repo';
import { migratedDb } from './helpers/db';

const x: Experiment = { id: 'x', defId: 'fade-14', situation: 'after replying', intention: 'put it down', practiceId: 'after-send', startDay: '2026-12-20', status: 'running', fadeAgreed: null, pausedOn: null, pausedDays: 0, createdAt: 1 };
const check = (day: number, p: Partial<DayCheck>): DayCheck => ({ dayKey: `d${day}`, cameUp: 'yes', intended: '', did: '', noticedWhen: null, prompted: null, followedIntention: null, changedOnPurpose: null, burden: null, trialId: 'x', trialDay: day, createdAt: 1, ...p });

describe('fourteen days', () => {
  it('watches, practises, then asks before letting reminders go', () => {
    expect(experimentToday(x, '2026-12-22')).toMatchObject({ day: 3, plan: { phase: 'watch', cueLimit: 0 }, practiceId: null });
    expect(experimentToday(x, '2026-12-23')).toMatchObject({ day: 4, plan: { cueLimit: 2 }, practiceId: 'after-send' });
    expect(experimentToday(x, '2026-12-30')).toMatchObject({ day: 11, askToFade: true, plan: { cueLimit: 2 } });
    expect(experimentToday({ ...x, fadeAgreed: true }, '2026-12-30')).toMatchObject({ askToFade: false, plan: { phase: 'alone', cueLimit: 0 }, practiceId: null });
    expect(experimentToday({ ...x, fadeAgreed: false }, '2026-12-30')).toMatchObject({ askToFade: false, plan: { cueLimit: 2 }, practiceId: 'after-send' });
    expect(experimentToday(x, '2027-01-03')?.over).toBe(true);
  });
  it('does not count paused days', () => {
    const p = pause(x, '2026-12-22');
    expect(experimentDay(p, '2026-12-28')).toBe(3);
    expect(cueLimit(p, '2026-12-28')).toBeUndefined();
    expect(experimentDay(resume(p, '2026-12-28'), '2026-12-28')).toBe(3);
  });
  it('keeps a 1 am answer on the day it belongs to, across months', () => {
    expect(logicalDayKey(new Date(2026, 11, 21, 1, 0), 16 * 60)).toBe('2026-12-20');
    expect(daysBetween('2026-12-31', '2027-01-01')).toBe(1);
  });
});

describe('what it shows', () => {
  const own = { noticedWhen: 'during' as const, prompted: false, followedIntention: true };
  it('counts days noticed alone and followed, out of days it came up, and shows gaps', () => {
    const r = experimentResult(x, [
      check(1, own), check(2, { cameUp: 'no' }),
      check(4, { ...own, prompted: true }), check(5, own), check(6, { noticedWhen: 'asked', followedIntention: true }), check(7, { ...own, followedIntention: false, changedOnPurpose: true }),
    ], '2026-12-27');
    expect(r[0]).toEqual({ phase: 'watch', days: 3, answered: 2, missing: 1, opportunities: 1, onTheirOwn: 1, changedOnPurpose: 0 });
    expect(r[1]).toEqual({ phase: 'practise', days: 5, answered: 4, missing: 1, opportunities: 4, onTheirOwn: 1, changedOnPurpose: 1 });
  });
  it('leaves a phase without opportunities unknown', () => {
    expect(experimentResult(x, [check(1, { cameUp: 'no' })], '2026-12-20')[0]).toMatchObject({ opportunities: 0, onTheirOwn: 0, answered: 1 });
  });
  it('compares two ways of practising without a winner', () => {
    expect(approachFor(4)).not.toBe(approachFor(5));
    const s = (approach: 'return' | 'observe', strain: number | null) => newSession({ id: `${approach}${strain}`, practiceId: 'after-send', startedAt: 5, status: 'completed', approach, strain, carried: 'yes' });
    expect(compareApproaches([s('return', 6), s('return', 3), s('observe', null)], 1)).toEqual({ return: { count: 2, strain: 4.5, carried: 2 }, observe: { count: 1, strain: null, carried: 1 } });
  });
  it('is stored and deleted with everything else', async () => {
    const db = await migratedDb();
    await repo.saveExperiment(db, x);
    await repo.saveExperiment(db, { ...x, fadeAgreed: true });
    expect(await repo.listExperiments(db)).toEqual([{ ...x, fadeAgreed: true }]);
    await deleteEverything(db);
    expect(await repo.listExperiments(db)).toEqual([]);
  });
});
