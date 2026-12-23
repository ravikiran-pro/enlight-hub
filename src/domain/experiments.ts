import type { Approach, DayCheck, PracticeSession } from './types';

export type Phase3 = 'watch' | 'practise' | 'alone';

export interface Experiment {
  id: string;
  defId: string;
  /** The situation being watched, in the person's words. */
  situation: string;
  /** What they would like to do instead. */
  intention: string;
  practiceId: string;
  startDay: string;
  status: 'running' | 'paused' | 'finished' | 'stopped';
  /** Agreement to let the daytime cues go. Null until asked. */
  fadeAgreed: boolean | null;
  pausedOn: string | null;
  pausedDays: number;
  createdAt: number;
}

export interface DayPlan {
  phase: Phase3;
  title: string;
  task: string;
  /** Most daytime cues allowed. Null leaves the person's own setting alone. */
  cueLimit: number | null;
  /** null: no practice today. 'chosen': the one picked at the start. Otherwise a practice id. */
  practice: 'chosen' | string | null;
}

export interface ExperimentDef {
  id: string;
  title: string;
  summary: string;
  length: number;
  /** Asks before the cues are removed. */
  fades: boolean;
  /** The person picks one practice. Otherwise each day brings its own. */
  ownPractice: boolean;
  day: (n: number) => DayPlan;
}

const FADE: ExperimentDef = {
  id: 'fade-14',
  title: 'Fourteen days, then without me',
  summary: 'Three days of watching, seven of practising, four without reminders. It shows whether you notice on your own.',
  length: 14,
  fades: true,
  ownPractice: true,
  day: (n) => {
    if (n <= 3) return { phase: 'watch', title: 'Just watch', task: 'No practice and no reminders. Live as usual. There is one question this evening.', cueLimit: 0, practice: null };
    if (n <= 10) return { phase: 'practise', title: 'Practise', task: 'Try the practice when the situation comes up. Two reminders at most.', cueLimit: 2, practice: 'chosen' };
    return { phase: 'alone', title: 'On your own', task: 'No reminders during the day. See what you notice without them.', cueLimit: 0, practice: null };
  },
};

const PRACTISE: DayPlan = { phase: 'practise', title: 'Practise', task: 'Try the practice when the situation comes up.', cueLimit: null, practice: 'chosen' };

const ONE: ExperimentDef = {
  id: 'one-day',
  title: 'One day',
  summary: 'One situation, one practice, one question in the evening. Enough to see whether this is for you.',
  length: 1,
  fades: false,
  ownPractice: true,
  day: () => PRACTISE,
};

const WEEK: ExperimentDef = {
  id: 'week-7',
  title: 'Seven days',
  summary: 'Two days of watching, then five of practising the same thing. Long enough to meet a good day and a bad one.',
  length: 7,
  fades: false,
  ownPractice: true,
  day: (n) => (n <= 2 ? { phase: 'watch', title: 'Just watch', task: 'No practice and no reminders. Live as usual. There is one question this evening.', cueLimit: 0, practice: null } : { ...PRACTISE, cueLimit: 2, task: 'Try the practice when the situation comes up. Two reminders at most.' }),
};

const PATH_PRACTICES = ['sound-silence', 'breathing', 'body-scan', 'walking', 'eating', 'stillness', 'urge-observation', 'boredom', 'after-send', 'intention-before-opening', 'impulse-pause', 'urge-to-interrupt', 'door-anchor', 'effort-non-forcing', 'belief-investigation'];

const PATH: ExperimentDef = {
  id: 'path-21',
  title: 'Twenty-one days, many ways in',
  summary: 'Two days of watching, fifteen days with a different practice each, and four without reminders. It helps you find which ones are yours.',
  length: 21,
  fades: true,
  ownPractice: false,
  day: (n) => {
    if (n <= 2) return WEEK.day(1);
    if (n <= 17) return { phase: 'practise', title: n <= 7 ? 'Senses and body' : n <= 13 ? 'What pulls you' : 'In ordinary life', task: 'A different practice today. If it is not for you, that is worth knowing too.', cueLimit: 2, practice: PATH_PRACTICES[n - 3]! };
    return { phase: 'alone', title: 'On your own', task: 'No reminders during the day. Use whichever practice you liked, or none.', cueLimit: 0, practice: null };
  },
};

export const EXPERIMENTS: ExperimentDef[] = [ONE, WEEK, FADE, PATH];
export const getExperimentDef = (id: string) => EXPERIMENTS.find((d) => d.id === id);

/** Whole days between two day keys. Uses UTC so daylight saving never adds or loses a day. */
export function daysBetween(a: string, b: string): number {
  const at = (k: string) => Date.UTC(...(k.split('-').map((x, i) => Number(x) - (i === 1 ? 1 : 0)) as [number, number, number]));
  return Math.round((at(b) - at(a)) / 86_400_000);
}

/** Which day of the experiment this is, starting at 1. Paused days do not count. */
export function experimentDay(x: Experiment, today: string): number {
  const until = x.status === 'paused' && x.pausedOn ? x.pausedOn : today;
  return daysBetween(x.startDay, until) - x.pausedDays + 1;
}

export interface Today {
  day: number;
  def: ExperimentDef;
  plan: DayPlan;
  practiceId: string | null;
  /** The question about fading should be asked now. */
  askToFade: boolean;
  over: boolean;
}

export function experimentToday(x: Experiment, today: string): Today | null {
  const def = getExperimentDef(x.defId);
  if (!def) return null;
  const day = experimentDay(x, today);
  const over = day > def.length;
  let plan = def.day(Math.min(Math.max(day, 1), def.length));
  const askToFade = def.fades && !over && plan.phase === 'alone' && x.fadeAgreed === null;
  // Without agreement the practice goes on as before.
  if (def.fades && plan.phase === 'alone' && x.fadeAgreed !== true) {
    plan = { ...plan, title: 'Practise', task: 'Try the practice when the situation comes up. Two reminders at most.', cueLimit: 2, practice: def.ownPractice ? 'chosen' : null };
  }
  return { day, def, plan, practiceId: plan.practice === 'chosen' ? x.practiceId : plan.practice, askToFade, over };
}

/** The daily limit on cues, or undefined when nothing is running. */
export function cueLimit(x: Experiment | null, today: string): number | undefined {
  if (!x || x.status !== 'running') return undefined;
  const now = experimentToday(x, today);
  return now && !now.over ? now.plan.cueLimit ?? undefined : undefined;
}

export const pause = (x: Experiment, today: string): Experiment => ({ ...x, status: 'paused', pausedOn: today });
export const resume = (x: Experiment, today: string): Experiment => ({
  ...x,
  status: 'running',
  pausedDays: x.pausedDays + (x.pausedOn ? daysBetween(x.pausedOn, today) : 0),
  pausedOn: null,
});

/** Two ways of attending, on alternate days, so they can be compared. Never ranked. */
export function approachFor(day: number): Approach {
  return day % 2 === 0 ? 'return' : 'observe';
}

export const APPROACH_TEXT: Record<Approach, { title: string; text: string }> = {
  return: { title: 'Coming back on purpose', text: 'Each time attention leaves, bring it back deliberately.' },
  observe: { title: 'Watching without steering', text: 'Let the urge come and go. Do not try to change it.' },
};

export interface PhaseResult {
  phase: Phase3;
  days: number;
  answered: number;
  missing: number;
  /** Days on which the situation came up. */
  opportunities: number;
  /** Of those, days the person noticed without a prompt and did what they intended. */
  onTheirOwn: number;
  changedOnPurpose: number;
}

/**
 * What the answers show, phase by phase. Raw counts only. A phase without a single
 * opportunity is unknown, never zero.
 */
export function experimentResult(x: Experiment, checks: DayCheck[], today: string): PhaseResult[] {
  const def = getExperimentDef(x.defId);
  if (!def) return [];
  const mine = checks.filter((c) => c.trialId === x.id);
  const last = Math.min(def.length, experimentDay(x, today));
  const out = new Map<Phase3, PhaseResult>();
  for (let n = 1; n <= last; n++) {
    const phase = def.day(n).phase;
    const r = out.get(phase) ?? { phase, days: 0, answered: 0, missing: 0, opportunities: 0, onTheirOwn: 0, changedOnPurpose: 0 };
    r.days++;
    const c = mine.find((k) => k.trialDay === n);
    if (!c) r.missing++;
    else {
      r.answered++;
      if (c.cameUp === 'yes') {
        r.opportunities++;
        const noticed = c.noticedWhen === 'before' || c.noticedWhen === 'during' || c.noticedWhen === 'after';
        if (noticed && c.prompted === false && c.followedIntention === true) r.onTheirOwn++;
        if (c.changedOnPurpose === true) r.changedOnPurpose++;
      }
    }
    out.set(phase, r);
  }
  return [...out.values()];
}

/** Average strain for each way of practising, with how many sessions it rests on. */
export function compareApproaches(sessions: PracticeSession[], since: number): Record<Approach, { count: number; strain: number | null; carried: number }> {
  const of = (a: Approach) => {
    const mine = sessions.filter((s) => s.approach === a && s.endedAt >= since);
    const rated = mine.filter((s) => s.strain !== null);
    return {
      count: mine.length,
      strain: rated.length ? Math.round((rated.reduce((n, s) => n + s.strain!, 0) / rated.length) * 10) / 10 : null,
      carried: mine.filter((s) => s.carried === 'yes' || s.carried === 'little').length,
    };
  };
  return { return: of('return'), observe: of('observe') };
}
