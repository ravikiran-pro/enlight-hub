/**
 * Circles: a few people who practise at the same time in their own places. Shared by the app
 * and the service. There is no free text except a name, no ranking, no streak and no feed.
 */
export const SIGNALS = ['here', 'hard', 'quiet', 'thanks'] as const;
export type Signal = (typeof SIGNALS)[number];

export const SIGNAL_TEXT: Record<Signal, string> = {
  here: 'I am here too',
  hard: 'A hard day today',
  quiet: 'Sitting quietly now',
  thanks: 'Thank you all',
};

export const CIRCLE_LIMITS = { members: 12, perPerson: 3, name: 40, alias: 24, share: 50 };

/** A total is shown only when at least this many people shared, so nobody can work out one person’s number. */
export const ENOUGH = 3;

export interface CircleView {
  id: string;
  name: string;
  /** Only the person who made the circle sees the code. */
  code: string | null;
  owner: boolean;
  members: Array<{ id: string; alias: string; me: boolean }>;
  /** People who shared in the last seven days, and their sum when there are enough of them. */
  week: { people: number; total: number | null };
  sharedToday: number | null;
  signals: Array<{ memberId: string; signal: Signal; day: string }>;
}
