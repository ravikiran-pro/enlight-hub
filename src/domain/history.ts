import { needsCare } from './care';
import { entryTitle } from './entry';
import type { Entry, PracticeSession, Revisit } from './types';

export interface PracticeCount {
  practiceId: string;
  /** Finished or stopped early. Both count as having done it. */
  times: number;
  minutes: number;
  lastAt: number;
}

const done = (s: PracticeSession) => s.status === 'completed' || s.status === 'stopped_early';

/** What the person has done, most recent first. No streaks, targets or gaps. */
export function practiceCounts(sessions: PracticeSession[]): PracticeCount[] {
  const by = new Map<string, { sec: number } & PracticeCount>();
  for (const s of sessions.filter(done)) {
    const c = by.get(s.practiceId) ?? { practiceId: s.practiceId, times: 0, minutes: 0, lastAt: 0, sec: 0 };
    c.times++;
    c.sec += s.actualSec;
    c.lastAt = Math.max(c.lastAt, s.endedAt);
    by.set(s.practiceId, c);
  }
  return [...by.values()].map(({ sec, ...c }) => ({ ...c, minutes: Math.round(sec / 60) })).sort((a, b) => b.lastAt - a.lastAt);
}

/** How much to explain. Familiar practices get less, so the app gets out of the way. */
export function guidanceLevel(sessions: PracticeSession[], practiceId: string): 'full' | 'short' | 'quiet' {
  const times = sessions.filter((s) => s.practiceId === practiceId && s.status === 'completed').length;
  return times >= 7 ? 'quiet' : times >= 3 ? 'short' : 'full';
}

export interface Discovery {
  id: string;
  text: string;
  at: number;
  practiceId: string | null;
  star: boolean;
}

/** Things the person wrote after a practice, or starred. */
export function discoveries(sessions: PracticeSession[]): Discovery[] {
  return sessions
    .filter((s) => done(s) && (s.star || s.note.trim()))
    .map((s) => ({ id: s.id, text: s.note.trim(), at: s.endedAt, practiceId: s.practiceId, star: s.star }))
    .sort((a, b) => b.at - a.at);
}

const DAY = 86_400_000;

/**
 * One thing from about a month ago worth looking at again. Starred discoveries come
 * first, then the person's own moments. Each is offered once, or again a week after “not now”.
 */
export function toRevisit(input: { sessions: PracticeSession[]; entries: Entry[]; revisits: Revisit[]; now: number }): Discovery | null {
  const { now } = input;
  const seen = new Map(input.revisits.map((r) => [r.targetId, r]));
  const free = (id: string) => {
    const r = seen.get(id);
    return !r || (r.answer === 'later' && now - r.createdAt > 7 * DAY);
  };
  const inTime = (at: number) => now - at >= 28 * DAY && now - at <= 60 * DAY;
  // Only one look back a week, however much there is.
  if (input.revisits.some((r) => now - r.createdAt < 7 * DAY)) return null;
  // Something said at a very hard time is not handed back as a surprise.
  const found = discoveries(input.sessions).filter((d) => d.text && !needsCare(d.text));
  const moments: Discovery[] = input.entries
    .filter((e) => !e.deleted && !e.sample && !e.practiceId && e.kind === 'incident' && !e.tags.includes('dream') && !needsCare(e.situation, e.feeling, e.thought, e.action, e.consequence, e.intention))
    .map((e) => ({ id: e.id, text: entryTitle(e), at: e.createdAt, practiceId: null, star: false }));
  return [...found.filter((d) => d.star), ...found.filter((d) => !d.star), ...moments].find((d) => inTime(d.at) && free(d.id)) ?? null;
}
