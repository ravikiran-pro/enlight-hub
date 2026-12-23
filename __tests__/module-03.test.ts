import { fewer, planSchedule, shouldOfferFewer, snoozeUntil } from '../src/domain/cues';
import { isInQuiet, minuteOfDay } from '../src/domain/time';
import type { CueEvent, ReminderSettings } from '../src/domain/types';
import * as repo from '../src/data/repo';
import { migratedDb } from './helpers/db';

const base: ReminderSettings = { ...repo.DEFAULT_REMINDERS, evening: false };
const night: ReminderSettings = { ...base, window: { startMinute: 16 * 60, lengthMinute: 11 * 60 }, quiet: null, frequency: 'often' };

describe('planning cues', () => {
  it('covers a week, in order, never in quiet hours and never in the past', () => {
    const now = new Date(2026, 11, 20, 9, 0);
    const plan = planSchedule(base, now);
    expect(new Set(plan.map((c) => c.dayKey)).size).toBe(7);
    expect(plan.every((c) => c.at > now && !isInQuiet(minuteOfDay(c.at), base.quiet))).toBe(true);
    expect(plan.map((c) => +c.at)).toEqual(plan.map((c) => +c.at).sort((a, b) => a - b));
  });
  it('keeps the rest of tonight when a 4 pm to 3 am day is opened after midnight', () => {
    const evening = planSchedule(night, new Date(2026, 11, 20, 16, 1)).filter((c) => c.dayKey === '2026-12-20');
    const late = planSchedule(night, new Date(2026, 11, 21, 0, 30)).filter((c) => c.dayKey === '2026-12-20');
    const expected = evening.filter((c) => c.at > new Date(2026, 11, 21, 0, 30));
    expect(expected.length).toBeGreaterThan(0);
    expect(late.map((c) => c.id)).toEqual(expected.map((c) => c.id));
  });
  it('gives the same times however often the app is opened', () => {
    const a = planSchedule(base, new Date(2026, 11, 20, 9, 0)).map((c) => c.id);
    const b = planSchedule(base, new Date(2026, 11, 20, 9, 1)).map((c) => c.id);
    expect(b.every((id) => a.includes(id))).toBe(true);
  });
  it('respects weekdays, fixed times, pause and a daily limit', () => {
    const now = new Date(2026, 11, 20, 8, 0); // a Sunday
    expect(planSchedule({ ...base, weekdays: [1] }, now).every((c) => c.at.getDay() === 1)).toBe(true);
    const fixed = planSchedule({ ...base, timing: 'fixed', fixedTimes: [23 * 60, 15 * 60, 10 * 60] }, now, { days: 1 });
    expect(fixed.map((c) => minuteOfDay(c.at))).toEqual([10 * 60, 15 * 60]);
    expect(planSchedule({ ...base, pauseAll: true }, now)).toEqual([]);
    expect(planSchedule({ ...base, frequency: 'often' }, now, { days: 1, dailyLimit: 2 })).toHaveLength(2);
    expect(planSchedule({ ...base, evening: true }, now, { days: 1, dailyLimit: 0 }).map((c) => c.kind)).toEqual(['evening']);
  });
  it('snoozes twenty minutes, but not into quiet hours', () => {
    expect(snoozeUntil(new Date(2026, 11, 20, 12, 0), base)).toEqual(new Date(2026, 11, 20, 12, 20));
    expect(snoozeUntil(new Date(2026, 11, 20, 21, 50), base)).toBeNull();
  });
});

describe('answers', () => {
  const cue = (i: number, answer: CueEvent['answer'] = null): CueEvent => ({ id: `cue-${i}`, plannedAt: i, dayKey: 'd', kind: 'cue', practiceId: 'door-anchor', answer, answeredAt: null });
  it('offers fewer after five unanswered cues, and never more', () => {
    const silent = [1, 2, 3, 4, 5].map((i) => cue(i));
    expect(shouldOfferFewer(silent, base, 10)).toBe(true);
    expect(shouldOfferFewer([...silent.slice(1), cue(6, 'noticed')], base, 10)).toBe(false);
    expect(shouldOfferFewer(silent, { ...base, frequency: 'few' }, 10)).toBe(false);
    expect(fewer({ ...base, frequency: 'often' }).frequency).toBe('normal');
  });
  it('keeps past cues when the plan changes, and records an answer once', async () => {
    const db = await migratedDb();
    await repo.replaceUpcomingCues(db, [cue(1), cue(50), cue(60)], 0);
    await repo.replaceUpcomingCues(db, [cue(70)], 10);
    expect((await repo.listCueEvents(db)).map((c) => c.id)).toEqual(['cue-70', 'cue-1']);
    await repo.answerCue(db, 'cue-1', 'later', 11);
    await repo.answerCue(db, 'cue-1', 'noticed', 12);
    await repo.answerCue(db, 'cue-1', 'later', 13);
    expect((await repo.listCueEvents(db))[1]).toMatchObject({ answer: 'noticed', answeredAt: 12 });
  });
});
