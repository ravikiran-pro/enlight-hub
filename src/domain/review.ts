import { getPractice } from './practices';
import { derivePatterns, experimentFor, type PatternCard } from './patterns';
import type { Entry, PatternDecision, PracticeSession } from './types';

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
          ? 'Nothing recorded this week yet. One short entry after a moment that interests you is enough to start.'
          : 'One observation is not a pattern yet. Record a second similar moment, and we will look again.',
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
    note: `Based on ${top.matchCount} observations. Check the examples and the exception before you accept this.`,
  };
}

function alternativeFor(card: PatternCard): string {
  if (card.behaviour === 'scroll') {
    return 'Maybe the scrolling is a way of taking a break, and the real need is rest. Does a planned break fit better?';
  }
  if (card.behaviour === 'reply') {
    return 'Maybe the reply itself is the hard part, and the phone is just the next thing you reach for.';
  }
  return 'Maybe a different trigger is involved. Which part of the moment came first?';
}

export function practiceTitle(id: string | null): string {
  if (!id) return '';
  return getPractice(id)?.title ?? '';
}
