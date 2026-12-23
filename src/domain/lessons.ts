import type { Lesson } from './types';

/**
 * Approved lessons. Every body is an original paraphrase, never a quotation.
 * Attributed lessons link to the source so the reader can check wording and
 * context. Add a lesson here only after it has been reviewed.
 */
export const LESSONS: Lesson[] = [
  {
    id: 'return-first-attention',
    title: 'Attention wanders, and returning is the practice',
    body:
      'Attention drifts within seconds of starting almost any activity. Noticing the drift is the moment of awareness. Coming back is the practice itself, not a sign of failure.',
    attribution: 'Return',
    topics: ['attention', 'drift', 'wander', 'focus', 'reading', 'phone'],
    practiceIds: ['first-reading', 'effort-non-forcing'],
  },
  {
    id: 'return-observe-without-control',
    title: 'Observing is different from controlling',
    body:
      'You can watch a thought, a feeling or a sensation without trying to change it. Some people find that trying to stop thinking adds tension; others find that clear noticing softens it. Notice which applies to you.',
    attribution: 'Return',
    topics: ['thoughts', 'control', 'stillness', 'restless', 'silence', 'mind'],
    practiceIds: ['silent-sitting', 'thought-observation'],
  },
  {
    id: 'return-deliberate-remembering',
    title: 'Remembering yourself during an ordinary task',
    body:
      'Ouspensky described trying to remember oneself while going about everyday activity, and noticing how quickly that attention fades into automatic reaction. The approach is to attempt the remembering briefly, then notice what happened, without assuming it always works.',
    attribution: 'Ouspensky',
    sourceUrl: 'https://www.gurdjieff.org/ouspensky-collin.htm',
    topics: ['remember', 'self', 'work', 'automatic', 'reaction', 'ordinary'],
    practiceIds: ['effort-non-forcing', 'divided-attention'],
  },
  {
    id: 'return-effort',
    title: 'The question of effort',
    body:
      'Krishnamurti questioned whether effort is the right way to change. He invited listeners to look closely at how effort is used, and whether it creates the tension it hopes to remove. Treat this as a question to investigate, not an answer.',
    attribution: 'Krishnamurti',
    sourceUrl: 'https://kfoundation.org/urgency-of-change-podcast-episode-138-krishnamurti-on-effort/',
    topics: ['effort', 'force', 'tension', 'strain', 'work', 'stuck'],
    practiceIds: ['effort-non-forcing'],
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

const BY_ID = new Map(LESSONS.map((l) => [l.id, l]));

export function getLesson(id: string): Lesson | undefined {
  return BY_ID.get(id);
}
