import { t } from '../i18n';
import { getPractice } from './practices';
import type { HelpStyle, Profile, ReasonForExploring } from './types';

export const REASON_OPTIONS: Array<{ id: ReasonForExploring; label: string }> = [
  { id: 'habit', label: 'A habit I keep repeating' },
  { id: 'relationship', label: 'Something with other people' },
  { id: 'meditation', label: 'My meditation' },
  { id: 'suffering', label: 'Something that hurts' },
  { id: 'meaning', label: 'Questions about meaning' },
  { id: 'curiosity', label: 'Just curious' },
  { id: 'own', label: 'Something else' },
];

/** The follow-up that a reason opens. Each answer leads to a different first practice. */
export const DETAIL: Partial<Record<ReasonForExploring, { title: string; options: Array<{ id: string; label: string }> }>> = {
  habit: {
    title: 'Which habit?',
    options: [
      { id: 'scroll', label: 'I keep scrolling' },
      { id: 'avoid', label: 'I put things off' },
      { id: 'busy', label: 'I can’t do nothing' },
      { id: 'unknown', label: 'I don’t know yet' },
    ],
  },
  relationship: {
    title: 'What tends to happen?',
    options: [
      { id: 'interrupt', label: 'I interrupt people' },
      { id: 'defend', label: 'I defend myself before listening' },
      { id: 'message', label: 'I send messages I regret' },
      { id: 'unknown', label: 'I don’t know yet' },
    ],
  },
  meditation: {
    title: 'Where does it get difficult?',
    options: [
      { id: 'leave', label: 'I get up early' },
      { id: 'force', label: 'I try too hard' },
      { id: 'carry', label: 'It is gone once I stand up' },
      { id: 'unknown', label: 'I don’t know yet' },
    ],
  },
};

export const SCROLL_START = [
  { id: 'before', label: 'Before I open anything' },
  { id: 'after', label: 'After I have replied to someone' },
  { id: 'later', label: 'Much later, without noticing' },
  { id: 'unknown', label: 'I don’t know' },
];

export const FEELING_OPTIONS = ['Restless', 'Tense', 'Flat', 'Curious', 'Unsure', 'Nothing in particular'];
export const TRIED_OPTIONS = ['Meditation', 'Breathing exercises', 'Journalling', 'App limits', 'Talking to someone', 'Nothing yet'];

/** What not to offer again when something made it harder. */
const TRIED_PRACTICES: Record<string, string[]> = {
  Meditation: ['silent-sitting', 'body-scan', 'thought-observation'],
  'Breathing exercises': ['breathing'],
  Journalling: ['habit-reconstruction', 'evening-review'],
  'App limits': ['intention-before-opening'],
};

export const HELP_OPTIONS: Array<{ id: HelpStyle; label: string; detail: string }> = [
  { id: 'gentle', label: 'Gentle', detail: 'Reflect back what you said, one question at a time.' },
  { id: 'direct', label: 'Direct', detail: 'Name a pattern and ask me to test it.' },
  { id: 'quiet', label: 'Quiet', detail: 'Mostly exercises, very few words.' },
  { id: 'challenging', label: 'Push back', detail: 'Look for what does not fit my explanation.' },
  { id: 'comparative', label: 'Compare', detail: 'Show two approaches side by side with their sources.' },
];

export type OnboardingStep = 'journey' | 'intro' | 'reason' | 'detail' | 'scrollStart' | 'lastTime' | 'feelings' | 'tried' | 'firstPractice' | 'helpStyle' | 'day' | 'plan';

export function emptyProfile(): Profile {
  return {
    onboardedAt: null,
    reason: null,
    reasonOwnText: '',
    detail: null,
    scrollStart: null,
    lastTimeBefore: '',
    lastTimeDid: '',
    lastTimeNoticed: '',
    keepLastTime: true,
    feelings: [],
    triedBefore: [],
    madeHarder: [],
    helpStyle: 'gentle',
    language: null,
    focusText: '',
    preferredPracticeIds: [],
    onboardingAt: 'journey',
    themeMode: 'system',
    hapticsOn: true,
    sound: { startBell: false, endBell: true, interval: 0, rain: false },
    showDrafts: false,
  };
}

/** The steps for this person, in order. Only questions that change something are included. */
export function stepsFor(p: Pick<Profile, 'reason' | 'detail'>): OnboardingStep[] {
  const steps: OnboardingStep[] = ['journey', 'intro', 'reason'];
  if (p.reason && DETAIL[p.reason]) steps.push('detail');
  if (p.reason === 'habit' && p.detail === 'scroll') steps.push('scrollStart');
  // Someone who is only curious has no “last time” to describe.
  if (p.reason !== 'curiosity' && p.reason !== 'meaning') steps.push('lastTime');
  steps.push('feelings', 'tried', 'firstPractice', 'helpStyle', 'day', 'plan');
  return steps;
}

export function stepAfter(p: Pick<Profile, 'reason' | 'detail'>, at: OnboardingStep): OnboardingStep {
  const steps = stepsFor(p);
  return steps[Math.min(steps.length - 1, steps.indexOf(at) + 1)] ?? 'plan';
}

export function stepBefore(p: Pick<Profile, 'reason' | 'detail'>, at: OnboardingStep): OnboardingStep {
  const steps = stepsFor(p);
  return steps[Math.max(1, steps.indexOf(at) - 1)] ?? 'intro';
}

/** Practices to leave out because something like them made things harder before. */
export function avoidedPractices(p: Pick<Profile, 'madeHarder'>): string[] {
  return p.madeHarder.flatMap((x) => TRIED_PRACTICES[x] ?? []);
}

/** The first practice and a plain sentence about it, for each answer. */
function start(p: Profile): { ids: string[]; focus: string } {
  const key = p.detail && p.detail !== 'unknown' ? p.detail : null;
  switch (key) {
    case 'scroll':
      if (p.scrollStart === 'after') return { ids: ['after-send', 'urge-observation'], focus: t('I want to reply to people and stop when I’m done. I’ll notice the first urge after I press send.') };
      if (p.scrollStart === 'before') return { ids: ['intention-before-opening', 'boredom'], focus: t('I want to know why I open it. I’ll name a reason before I do.') };
      if (p.scrollStart === 'later') return { ids: ['urge-observation', 'door-anchor'], focus: t('I want to notice sooner that I have drifted. I’ll use one everyday cue to check.') };
      return { ids: ['urge-observation', 'after-send'], focus: t('I want to see where the scrolling starts. I’ll look at one urge closely.') };
    case 'avoid':
      return { ids: ['next-action', 'urge-observation'], focus: t('I want to notice when I put something off. I’ll write one small next step.') };
    case 'busy':
      return { ids: ['boredom', 'stillness'], focus: t('I want to see what happens when there is nothing to do. I’ll try one empty minute.') };
    case 'interrupt':
      return { ids: ['urge-to-interrupt'], focus: t('I want to hear people out. In one conversation I’ll let one sentence finish.') };
    case 'defend':
      return { ids: ['urge-to-interrupt', 'impulse-pause'], focus: t('I want to notice when I start defending myself. I’ll feel my hands while I listen.') };
    case 'message':
      return { ids: ['impulse-pause', 'after-send'], focus: t('I want to choose what I send. I’ll take one breath before I reply.') };
    case 'leave':
      return { ids: ['stillness', 'silent-sitting'], focus: t('I want to see what comes just before I get up. I’ll look at one urge to move.') };
    case 'force':
      return { ids: ['effort-non-forcing', 'sound-silence'], focus: t('I want to compare trying and not trying. I’ll do a minute of each.') };
    case 'carry':
      return { ids: ['door-anchor', 'divided-attention'], focus: t('I want what I find in sitting to reach the rest of the day. I’ll link it to one door.') };
  }
  switch (p.reason) {
    case 'suffering':
      return { ids: ['sound-silence', 'walking'], focus: t('I want something steady when it hurts. I’ll begin with sounds outside me.') };
    case 'meaning':
      return { ids: ['belief-investigation', 'thought-observation'], focus: t('I want to look at one thing I believe and see where it came from.') };
    default:
      // “I don’t know” leads to a neutral attention exercise, never to a guess about the person.
      return { ids: ['sound-silence', 'door-anchor'], focus: t('I want to notice what is going on, without deciding in advance what it is.') };
  }
}

/**
 * Turn the answers into a starting plan. The person sees it, changes it and
 * confirms it before anything is saved.
 */
export function buildPlan(profile: Profile): { focusText: string; practiceIds: string[]; explanation: string } {
  const avoid = new Set(avoidedPractices(profile));
  const { ids, focus } = start(profile);
  const wanted = [...ids];
  if (profile.feelings.includes('Restless')) wanted.push('stillness');
  if (profile.feelings.includes('Tense')) wanted.push('sound-silence');
  if (profile.triedBefore.includes('Nothing yet')) wanted.push('first-reading');
  const practiceIds = [...new Set(wanted)].filter((id) => getPractice(id) && !avoid.has(id));
  return {
    focusText: profile.reasonOwnText.trim() || focus,
    practiceIds: practiceIds.length > 0 ? practiceIds : ['sound-silence'],
    explanation: t('Change any word, or take a practice out. Nothing starts until you say so.'),
  };
}
