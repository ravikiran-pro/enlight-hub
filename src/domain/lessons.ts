import { TEACHINGS } from './teachings';
import type { Lesson } from './types';

/**
 * Lessons in Return's own words, and lessons that paraphrase a teacher. No text is a
 * quotation. A lesson that names a teacher is shown only after a person has read it
 * beside its source and set `approvedBy` in teachings.ts. A test enforces this.
 */
const OWN: Lesson[] = [
  {
    id: 'return-first-attention',
    title: 'Attention wanders, and returning is the practice',
    body:
      'Attention drifts within seconds of starting almost any activity. Noticing the drift is the moment of awareness. Coming back is the practice itself, not a sign of failure.',
    attribution: 'Return',
    topics: ['attention', 'drift', 'wander', 'focus', 'reading', 'phone'],
    practiceIds: ['first-reading', 'divided-attention'],
  },
  {
    id: 'return-observe-without-control',
    title: 'Observing is different from controlling',
    body:
      'You can watch a thought, a feeling or a sensation without trying to change it. Some people find that trying to stop thinking adds tension; others find that clear noticing softens it. Notice which applies to you.',
    attribution: 'Return',
    contraryView: 'Others find that a clear task, such as counting breaths, makes observing easier than leaving attention free.',
    topics: ['thoughts', 'control', 'stillness', 'restless', 'silence', 'mind'],
    practiceIds: ['silent-sitting', 'thought-observation'],
  },
  {
    id: 'return-two-ways',
    title: 'Two ways of coming back',
    body:
      'You can bring attention back on purpose, again and again. Or you can stop steering and watch where it goes. Some people find the first one tiring, and others find the second one vague. Try both on different days and compare.',
    attribution: 'Return',
    contraryView: 'You may not need two ways. If one of them already works in ordinary life, keep it.',
    topics: ['effort', 'force', 'tension', 'strain', 'attention', 'compare', 'work'],
    practiceIds: ['effort-non-forcing', 'silent-sitting'],
  },
  {
    id: 'return-urges-change',
    title: 'Urges rise and change',
    body:
      'An urge is a sensation with a shape: it grows, peaks and fades. Rating it before and after a short pause shows whether you can let it change without acting on it. The result is information, not a score.',
    attribution: 'Return',
    topics: ['urge', 'craving', 'scroll', 'bored', 'restless', 'impulse'],
    practiceIds: ['urge-observation', 'boredom'],
  },
  {
    id: 'return-pause-after-send',
    title: 'The moment after you finish',
    body:
      'Many habits begin right after a task ends, when attention is free. A short pause at that moment, before the next app opens, shows where the choice really sits.',
    attribution: 'Return',
    topics: ['reply', 'message', 'send', 'instagram', 'reels', 'after', 'finish'],
    practiceIds: ['after-send', 'impulse-pause'],
  },
  {
    id: 'return-intention',
    title: 'Naming the purpose before you begin',
    body:
      'Saying why you are about to use something, and for how long, makes it easier to notice when the activity has drifted from its purpose. The aim is accuracy, not restriction.',
    attribution: 'Return',
    topics: ['intention', 'purpose', 'open', 'instagram', 'reels', 'plan'],
    practiceIds: ['intention-before-opening'],
  },
  {
    id: 'return-turning-points',
    title: 'Finding the turning point',
    body:
      'A pattern usually has a moment where a different response was possible. Describing the situation, the action and what followed helps locate that moment, which is where practice is most useful.',
    attribution: 'Return',
    topics: ['turning', 'pattern', 'review', 'moment', 'choice', 'situation'],
    practiceIds: ['habit-reconstruction', 'evening-review', 'impulse-pause'],
  },
  {
    id: 'return-listening',
    title: 'Listening until the end',
    body:
      'The urge to interrupt often appears before the other person has finished. Letting one sentence complete, and noticing the impulse, can show you when your reply began to form.',
    attribution: 'Return',
    topics: ['listening', 'interrupt', 'conversation', 'friend', 'speak'],
    practiceIds: ['urge-to-interrupt'],
  },
  {
    id: 'return-next-step',
    title: 'A small next step',
    body:
      'When a task feels heavy, naming the smallest next action often loosens the stuck feeling. You can then decide whether to act or to pause, rather than drift.',
    attribution: 'Return',
    topics: ['work', 'stuck', 'task', 'avoid', 'next', 'step'],
    practiceIds: ['next-action'],
  },
  {
    id: 'return-inquiry',
    title: 'Testing a belief against experience',
    body:
      'Beliefs often feel more certain than the evidence behind them. Writing where a belief came from, what supports it and where it fails separates what you know from what you assume.',
    attribution: 'Return',
    topics: ['belief', 'pattern', 'exception', 'fear', 'identity', 'explanation'],
    practiceIds: ['belief-investigation', 'counterexample'],
  },
];

export const LESSONS: Lesson[] = [...OWN, ...TEACHINGS];

const BY_ID = new Map(LESSONS.map((l) => [l.id, l]));

/** True when a lesson may be shown to everyone. */
export function isApproved(l: Lesson): boolean {
  return l.attribution === 'Return' || Boolean(l.review?.approvedBy);
}

let drafts = false;
/** Lets the owner read unapproved lessons inside the app. They are always marked as drafts. */
export function showDraftLessons(on: boolean): void {
  drafts = on;
}

/** The lessons the app may use right now, on every screen and in every guide reply. */
export function visibleLessons(): Lesson[] {
  return LESSONS.filter((l) => drafts || isApproved(l));
}

export function getLesson(id: string): Lesson | undefined {
  return BY_ID.get(id);
}

/** A lesson that goes with a practice, if one may be shown. */
export function lessonFor(practiceId: string, preferredId?: string): Lesson | undefined {
  const open = visibleLessons();
  return open.find((l) => l.id === preferredId) ?? open.find((l) => l.practiceIds.includes(practiceId));
}
