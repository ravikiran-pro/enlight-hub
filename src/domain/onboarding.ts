import { getPractice } from './practices';
import type { HelpStyle, Profile, ReasonForExploring } from './types';

export const REASON_OPTIONS: Array<{ id: ReasonForExploring; label: string }> = [
  { id: 'curiosity', label: 'Curiosity' },
  { id: 'habit', label: 'A habit I keep repeating' },
  { id: 'relationship', label: 'Something in my relationships' },
  { id: 'suffering', label: 'Something that hurts' },
  { id: 'meditation', label: 'My practice of meditation' },
  { id: 'meaning', label: 'Questions about meaning' },
  { id: 'own', label: 'Something else, in my words' },
];

export const FEELING_OPTIONS = ['Restless', 'Tense', 'Flat', 'Curious', 'Unsure', 'Nothing in particular'];

export const TRIED_OPTIONS = [
  'Meditation',
  'Breathing exercises',
  'Journalling',
  'Reading about it',
  'Talking to someone',
  'Nothing yet',
];

export const HELP_OPTIONS: Array<{ id: HelpStyle; label: string; detail: string }> = [
  { id: 'gentle', label: 'Gentle', detail: 'Reflect back what you said, one question at a time.' },
  { id: 'direct', label: 'Direct', detail: 'Name a pattern and ask me to test it.' },
  { id: 'quiet', label: 'Quiet', detail: 'Mostly exercises, very few words.' },
  { id: 'comparative', label: 'Compare', detail: 'Show two approaches side by side with their sources.' },
];

export function emptyProfile(): Profile {
  return {
    onboardedAt: null,
    reason: null,
    reasonOwnText: '',
    lastTimeBefore: '',
    lastTimeDid: '',
    lastTimeNoticed: '',
    feelings: [],
    triedBefore: [],
    helpStyle: 'gentle',
    focusText: '',
    preferredPracticeIds: [],
    onboardingStep: 0,
    themeMode: 'system',
    hapticsOn: true,
    sound: { startBell: false, endBell: true, interval: 0, rain: false },
    showDrafts: false,
  };
}

/**
 * Turn onboarding answers into a starting plan. The plan is editable: the
 * person sees it, changes the focus text, and confirms before anything is saved.
 */
export function buildPlan(profile: Profile): { focusText: string; practiceIds: string[]; explanation: string } {
  const ids: string[] = [];
  const add = (id: string) => {
    if (getPractice(id) && !ids.includes(id)) ids.push(id);
  };

  // The first practice is always an interactive, low-stakes reading exercise.
  add('first-reading');

  switch (profile.reason) {
    case 'habit':
      add('after-send');
      add('intention-before-opening');
      break;
    case 'suffering':
      add('silent-sitting');
      add('effort-non-forcing');
      break;
    case 'relationship':
      add('urge-to-interrupt');
      break;
    case 'meditation':
      add('silent-sitting');
      add('thought-observation');
      break;
    case 'meaning':
      add('belief-investigation');
      break;
    default:
      add('effort-non-forcing');
  }

  if (profile.feelings.includes('Restless') || profile.feelings.includes('Tense')) {
    add('urge-observation');
  }
  if (profile.triedBefore.includes('Nothing yet')) {
    add('door-anchor');
  }

  const reasonLabel = REASON_OPTIONS.find((r) => r.id === profile.reason)?.label ?? 'something you want to understand';
  const focus = profile.reasonOwnText.trim() || `Noticing ${reasonLabel.toLowerCase()} as it happens, and trying one different response.`;

  return {
    focusText: focus,
    practiceIds: ids,
    explanation:
      'You can change or remove any item. Nothing is scheduled until you confirm, and you can skip any step.',
  };
}

/** Steps of the interactive introduction, in order. Used by the onboarding screen. */
export const ONBOARDING_STEPS = [
  'intro',
  'reason',
  'lastTime',
  'feelings',
  'tried',
  'helpStyle',
  'day',
  'firstPractice',
  'plan',
] as const;

export type OnboardingStep = (typeof ONBOARDING_STEPS)[number];
