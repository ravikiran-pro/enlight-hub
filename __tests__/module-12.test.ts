import { EXPERIMENTS, cueLimit, experimentResult, experimentToday, type Experiment } from '../src/domain/experiments';
import { discoveries, guidanceLevel, practiceCounts, toRevisit } from '../src/domain/history';
import { getPractice } from '../src/domain/practices';
import { newEntry } from '../src/domain/entry';
import { newSession } from '../src/domain/session';
import * as repo from '../src/data/repo';
import { migratedDb } from './helpers/db';

const DAY = 86_400_000;
const NOW = +new Date(2026, 11, 23, 12);
const s = (id: string, p: Parameters<typeof newSession>[0] extends infer X ? Partial<X> : never) => newSession({ id, practiceId: 'boredom', startedAt: NOW, endedAt: NOW, status: 'completed', actualSec: 60, ...p } as never);
const x = (defId: string, startDay: string): Experiment => ({ id: 'x', defId, situation: 's', intention: '', practiceId: 'after-send', startDay, status: 'running', fadeAgreed: null, pausedOn: null, pausedDays: 0, createdAt: 1 });

describe('experiments of different lengths', () => {
  it('has 1, 7, 14 and 21 days, and every day is complete', () => {
    expect(EXPERIMENTS.map((d) => d.length)).toEqual([1, 7, 14, 21]);
    for (const d of EXPERIMENTS) for (let n = 1; n <= d.length; n++) {
      const plan = d.day(n);
      expect(plan.title && plan.task).toBeTruthy();
      if (plan.practice && plan.practice !== 'chosen') expect(getPractice(plan.practice)).toBeDefined();
      if (!d.ownPractice) expect(plan.practice).not.toBe('chosen');
    }
  });
  it('gives a new practice each day on the long one, and asks before reminders stop', () => {
    const def = EXPERIMENTS[3]!;
    const ids = Array.from({ length: 15 }, (_, i) => def.day(i + 3).practice);
    expect(new Set(ids).size).toBe(15);
    expect(experimentToday(x('path-21', '2026-12-01'), '2026-12-18')).toMatchObject({ day: 18, askToFade: true, plan: { cueLimit: 2 } });
  });
  it('is over the day after a one-day experiment and leaves reminders alone', () => {
    const one = x('one-day', '2026-12-23');
    expect(cueLimit(one, '2026-12-23')).toBeUndefined();
    expect(experimentToday(one, '2026-12-24')!.over).toBe(true);
    expect(experimentResult(one, [], '2026-12-24')).toHaveLength(1);
  });
});

describe('history without streaks', () => {
  it('counts what was done and keeps early stops', () => {
    expect(practiceCounts([s('a', {}), s('b', { status: 'stopped_early', actualSec: 30 }), s('c', { status: 'active' })])).toEqual([{ practiceId: 'boredom', times: 2, minutes: 2, lastAt: NOW }]);
  });
  it('collects notes and stars', () => {
    expect(discoveries([s('a', { note: 'it starts in the chest' }), s('b', {}), s('c', { star: true })]).map((d) => d.id).sort()).toEqual(['a', 'c']);
  });
  it('explains less as a practice becomes familiar', () => {
    const n = (k: number) => Array.from({ length: k }, (_, i) => s(`${i}`, {}));
    expect([0, 2, 3, 6, 7].map((k) => guidanceLevel(n(k), 'boredom'))).toEqual(['full', 'full', 'short', 'short', 'quiet']);
    expect(guidanceLevel(n(9), 'walking')).toBe('full');
  });
});

describe('looking again after a month', () => {
  const old = s('old', { note: 'the pull fades', endedAt: NOW - 30 * DAY });
  const starred = s('star', { note: 'a gap before the reach', star: true, endedAt: NOW - 40 * DAY });
  const base = { entries: [], revisits: [], now: NOW };
  it('offers a starred one first, and nothing recent', () => {
    expect(toRevisit({ ...base, sessions: [old, starred] })!.id).toBe('star');
    expect(toRevisit({ ...base, sessions: [s('new', { note: 'x' })] })).toBeNull();
  });
  it('uses their own moments when there are no notes, but never dreams', () => {
    const e = newEntry({ id: 'e', kind: 'incident', createdAt: NOW - 30 * DAY, dayKey: '2026-11-23', situation: 'after lunch' });
    expect(toRevisit({ ...base, sessions: [], entries: [e] })!.id).toBe('e');
    expect(toRevisit({ ...base, sessions: [], entries: [{ ...e, tags: ['dream'] }] })).toBeNull();
  });
  it('asks once a week at most, and returns to “not now”', () => {
    const r = (answer: 'same' | 'later', ago: number) => [{ targetId: 'star', answer, note: '', createdAt: NOW - ago * DAY }];
    expect(toRevisit({ ...base, sessions: [old, starred], revisits: r('same', 2) })).toBeNull();
    expect(toRevisit({ ...base, sessions: [old, starred], revisits: r('same', 9) })!.id).toBe('old');
    expect(toRevisit({ ...base, sessions: [starred], revisits: r('later', 9) })!.id).toBe('star');
  });
  it('is stored', async () => {
    const db = await migratedDb();
    const r = { targetId: 'a', answer: 'changed' as const, note: 'less often', createdAt: 3 };
    await repo.saveRevisit(db, r);
    expect(await repo.listRevisits(db)).toEqual([r]);
  });
});
