import { getPractice } from './practices';

export interface RoutineStep {
  practiceId: string;
  /** 0 for practices without a timer. */
  seconds: number;
}

/** A few practices in a row, put together by the person. */
export interface Routine {
  id: string;
  name: string;
  steps: RoutineStep[];
  createdAt: number;
}

export const MAX_STEPS = 6;

/** Starting points. They are copied, so the person can change them freely. */
export const STARTERS: Array<{ name: string; steps: RoutineStep[] }> = [
  { name: 'Before work', steps: [{ practiceId: 'sound-silence', seconds: 60 }, { practiceId: 'morning-intention', seconds: 0 }] },
  { name: 'Middle of the day', steps: [{ practiceId: 'stillness', seconds: 60 }, { practiceId: 'attention-switch', seconds: 90 }, { practiceId: 'next-action', seconds: 0 }] },
  { name: 'Before sleep', steps: [{ practiceId: 'body-scan', seconds: 180 }, { practiceId: 'evening-review', seconds: 0 }] },
];

export function stepFor(practiceId: string): RoutineStep {
  const p = getPractice(practiceId);
  const timed = p?.kind === 'timer' || p?.kind === 'observe' || p?.kind === 'urge';
  return { practiceId, seconds: timed ? p!.durationSec : 0 };
}

export function moveStep(steps: RoutineStep[], from: number, by: -1 | 1): RoutineStep[] {
  const to = from + by;
  if (to < 0 || to >= steps.length) return steps;
  const next = [...steps];
  [next[from], next[to]] = [next[to]!, next[from]!];
  return next;
}

/** Longer or shorter, within sensible limits. */
export function changeLength(step: RoutineStep, by: -1 | 1): RoutineStep {
  if (step.seconds === 0) return step;
  const sizes = [30, 60, 90, 120, 180, 300, 600, 900, 1200, 1800];
  const at = sizes.findIndex((s) => s >= step.seconds);
  return { ...step, seconds: sizes[Math.min(sizes.length - 1, Math.max(0, (at < 0 ? sizes.length - 1 : at) + by))]! };
}

export const totalMinutes = (r: Pick<Routine, 'steps'>): number => Math.max(1, Math.round(r.steps.reduce((n, s) => n + (s.seconds || 60), 0) / 60));
