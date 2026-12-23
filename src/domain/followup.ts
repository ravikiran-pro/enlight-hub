import { themesOf } from './patterns';
import type { Entry } from './types';

export interface FollowUp {
  /** Which part of the moment the answer fills in. */
  field: 'nextStep' | 'nextPlace' | 'noticedWhen' | 'intention';
  question: string;
  hint?: string;
  /** Tap answers. Without options the answer is a few words. */
  options?: Array<{ id: string; label: string }>;
  placeholder?: string;
}

export const NEXT_STEP_OPTIONS = [
  { id: 'returned', label: 'Went back to what I was doing' },
  { id: 'break', label: 'Took a break on purpose' },
  { id: 'drifted', label: 'Drifted somewhere else' },
  { id: 'unsure', label: 'Not sure' },
];

export const NOTICED_OPTIONS = [
  { id: 'before', label: 'Before it happened' },
  { id: 'during', label: 'While it was happening' },
  { id: 'after', label: 'Afterwards' },
  { id: 'asked', label: 'Only now, when asked' },
];

const PHONE = ['scroll', 'phone', 'reply'];

/**
 * The one follow-up worth asking about a moment, or null when nothing more is needed.
 * The question depends on what happened: a phone moment asks where the time went,
 * an interruption asks when the reply began to form.
 */
export function nextQuestion(e: Entry): FollowUp | null {
  if (e.kind === 'screen_time') return null;
  const themes = themesOf(e);
  const phone = themes.some((x) => PHONE.includes(x));

  if (phone && !e.planned && e.nextStep === null) {
    return { field: 'nextStep', question: 'After closing it, what happened next?', options: NEXT_STEP_OPTIONS };
  }
  if (e.nextStep === 'drifted' && !e.nextPlace.trim()) {
    return { field: 'nextPlace', question: 'Where did you end up?', placeholder: 'Another app, shopping, the news…' };
  }
  // A chosen break needs no correction and no more questions.
  if (e.planned || e.nextStep === 'break') return null;
  if (themes.includes('interrupt') && e.noticedWhen === null) {
    return {
      field: 'noticedWhen',
      question: 'When did your reply start to form?',
      hint: 'Only your own experience. There is no need to write what the other person said.',
      options: [
        { id: 'before', label: 'Before they had finished' },
        { id: 'during', label: 'As I was speaking' },
        { id: 'after', label: 'I saw it afterwards' },
        { id: 'unsure', label: 'Not sure' },
      ],
    };
  }
  if ((themes.includes('work') || themes.includes('avoid')) && !e.intention.trim()) {
    return { field: 'intention', question: 'What would have been the smallest next step?', placeholder: 'Open the file, write one line…' };
  }
  if (e.noticedWhen === null) return { field: 'noticedWhen', question: 'When did you notice?', options: NOTICED_OPTIONS };
  return null;
}

/** Put an answer into the moment. Choosing a break marks it as planned. */
export function answerFollowUp(e: Entry, field: FollowUp['field'], value: string): Entry {
  if (field === 'nextStep') return { ...e, nextStep: value as Entry['nextStep'], planned: e.planned || value === 'break' };
  if (field === 'noticedWhen') return { ...e, noticedWhen: value as Entry['noticedWhen'] };
  return { ...e, [field]: value };
}

/**
 * The evening question: one real moment from today that still has something to ask,
 * or, with nothing recorded, whether the chosen situation came up at all.
 */
export function eveningQuestion(entries: Entry[], dayKey: string): { entry: Entry; followUp: FollowUp } | 'came-up' | null {
  const today = entries.filter((e) => e.dayKey === dayKey && !e.deleted && !e.sample && (e.kind === 'incident' || e.kind === 'daily'));
  if (today.length === 0) return 'came-up';
  for (const entry of [...today].sort((a, b) => a.createdAt - b.createdAt)) {
    const followUp = nextQuestion(entry);
    if (followUp) return { entry, followUp };
  }
  return null;
}
