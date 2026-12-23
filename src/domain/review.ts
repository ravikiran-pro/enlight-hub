import { t } from '../i18n';
import { getPractice } from './practices';
import { derivePatterns, experimentFor, type PatternCard } from './patterns';
import { dateKey, logicalDayKey, minutesIntoDay } from './time';
import type { CueEvent, DayWindow, Entry, PatternDecision, PracticeSession, ReviewView } from './types';

export interface WeeklyReview {
  /** Number of live entries in the window. */
  entryCount: number;
  /** Entries marked as an independent return. */
  returnCount: number;
  /** Practice sessions that were completed (not skipped or stopped early). */
  completedCount: number;
  /** The strongest pattern, shown with its evidence. Null when there is too little data. */
  pattern: PatternCard | null;
  /** An exception to the pattern, if one exists. */
  exceptionEntryId: string | null;
  /** A competing explanation the person can confirm or reject. */
  alternativeExplanation: string | null;
  /** One experiment for the next week. */
  experimentId: string | null;
  /** Message when there is not enough evidence to claim a trend. */
  note: string;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Weekly review evidence, built only from what the person recorded.
 * With fewer than two supporting observations the review invites a second
 * observation instead of inventing a trend.
 */
export function buildWeeklyReview(input: {
  entries: Entry[];
  sessions: PracticeSession[];
  decisions: PatternDecision[];
  now: number;
}): WeeklyReview {
  const since = input.now - 7 * DAY_MS;
  const inWindow = input.entries.filter((e) => !e.deleted && e.createdAt >= since && e.createdAt <= input.now);
  const sessionsInWindow = input.sessions.filter((s) => s.endedAt >= since && s.endedAt <= input.now);
  const completed = sessionsInWindow.filter((s) => s.status === 'completed');
  const returns = inWindow.filter((e) => e.kind === 'return');

  const patterns = derivePatterns(inWindow, input.decisions);
  const top = patterns[0] ?? null;

  if (!top) {
    return {
      entryCount: inWindow.length,
      returnCount: returns.length,
      completedCount: completed.length,
      pattern: null,
      exceptionEntryId: null,
      alternativeExplanation: null,
      experimentId: null,
      note:
        inWindow.length === 0
          ? t('Nothing recorded this week yet. One short entry after a moment that interests you is enough to start.')
          : t('One observation is not a pattern yet. Record a second similar moment, and we will look again.'),
    };
  }

  const exception = top.exceptionEntryIds[0] ?? null;
  const experimentId = experimentFor(top);
  const alt = alternativeFor(top);

  return {
    entryCount: inWindow.length,
    returnCount: returns.length,
    completedCount: completed.length,
    pattern: top,
    exceptionEntryId: exception,
    alternativeExplanation: alt,
    experimentId,
    note: t('Based on {n} moments. Look at the exceptions before you accept it.', { n: top.matchCount }),
  };
}

function alternativeFor(card: PatternCard): string {
  if (card.behaviour === 'scroll') {
    return t('Maybe the scrolling is a way of taking a break, and the real need is rest. Does a planned break fit better?');
  }
  if (card.behaviour === 'reply') {
    return t('Maybe the reply itself is the hard part, and the phone is just the next thing you reach for.');
  }
  return t('Maybe a different trigger is involved. Which part of the moment came first?');
}

export function practiceTitle(id: string | null): string {
  if (!id) return '';
  return getPractice(id)?.title ?? '';
}

/** The Monday that begins the week a day belongs to. */
export function weekKeyOf(dayKey: string): string {
  const [y, m, d] = dayKey.split('-').map(Number) as [number, number, number];
  const date = new Date(y, m - 1, d);
  return dateKey(new Date(y, m - 1, d - ((date.getDay() + 6) % 7)));
}

/**
 * Which review to show this week: a plain list, or the pattern. The first is
 * random, then they take turns, so the person can compare them fairly.
 */
export function reviewVersion(views: ReviewView[], weekKey: string, random: () => number = Math.random): ReviewView['version'] {
  const now = views.find((v) => v.weekKey === weekKey);
  if (now) return now.version;
  const last = [...views].sort((a, b) => b.weekKey.localeCompare(a.weekKey))[0];
  if (!last) return random() < 0.5 ? 'plain' : 'pattern';
  return last.version === 'plain' ? 'pattern' : 'plain';
}

/** How often each review changed the next step, out of the weeks it was answered. */
export function compareReviews(views: ReviewView[]): Record<ReviewView['version'], { changed: number; answered: number }> {
  const of = (version: ReviewView['version']) => {
    const mine = views.filter((v) => v.version === version && v.changed !== null);
    return { changed: mine.filter((v) => v.changed === 'yes').length, answered: mine.length };
  };
  return { plain: of('plain'), pattern: of('pattern') };
}

export interface NoticingDay {
  dayKey: string;
  points: Array<{ id: string; minute: number; prompted: boolean }>;
  /** Nothing at all was recorded. That is unknown, not a day without noticing. */
  missing: boolean;
}

/** When the person noticed, day by day, by minutes since their day began. */
export function noticingWeek(input: { entries: Entry[]; cues: CueEvent[]; window: DayWindow; now: Date }): NoticingDay[] {
  const { startMinute } = input.window;
  const today = logicalDayKey(input.now, startMinute);
  const [y, m, d] = today.split('-').map(Number) as [number, number, number];
  return Array.from({ length: 7 }, (_, i) => {
    const dayKey = dateKey(new Date(y, m - 1, d - 6 + i));
    const entries = input.entries.filter((e) => e.dayKey === dayKey && !e.deleted);
    const cues = input.cues.filter((c) => c.dayKey === dayKey && c.answer !== null);
    const points = [
      ...entries
        .filter((e) => e.kind === 'return' || e.noticedWhen === 'before' || e.noticedWhen === 'during' || e.noticedWhen === 'after')
        .map((e) => ({ id: e.id, minute: minutesIntoDay(new Date(e.createdAt), startMinute), prompted: e.prompted === true })),
      ...cues.filter((c) => c.answer === 'noticed').map((c) => ({ id: c.id, minute: minutesIntoDay(new Date(c.answeredAt ?? c.plannedAt), startMinute), prompted: true })),
    ].sort((a, b) => a.minute - b.minute);
    return { dayKey, points, missing: entries.length === 0 && cues.length === 0 };
  });
}
