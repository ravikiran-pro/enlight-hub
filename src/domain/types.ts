// Shared domain types for Return. Pure TypeScript: no React Native imports.

export type PracticeFamily =
  | 'meditation'
  | 'attention'
  | 'habits'
  | 'daily_life'
  | 'inquiry'
  | 'daily_rhythm'
  | 'onboarding'
  | 'map_and_ai';

export type PracticeKind =
  | 'timer' // a timed, interactive activity with an always-available finish
  | 'urge' // rate an urge before and after a short pause
  | 'observe' // notice something and tap when it happens
  | 'write' // a short structured written reflection
  | 'intention' // choose a reason and a planned duration before an activity
  | 'check'; // a single-tap moment (independent return, noticed, etc.)

export type Phase = 'First app' | 'Pilot' | 'Next test' | 'Future' | 'Exclude';

export interface Practice {
  id: string;
  title: string;
  family: PracticeFamily;
  kind: PracticeKind;
  /** Suggested duration. 0 means the activity is untimed. */
  durationSec: number;
  /** One sentence a person reads before starting. */
  invitation: string;
  /** Short steps shown during the activity. */
  steps: string[];
  /** Follow-up question asked after finishing or stopping. */
  followUp: string;
  /** Catalogue area and phase this practice belongs to (provenance). */
  area: string;
  phase: Phase;
  /** Lesson id that explains the approach, if any. */
  lessonId?: string;
  /** Situation tags that make this practice relevant (see patterns.ts). */
  situationTags: string[];
}

export interface Lesson {
  id: string;
  title: string;
  /** Plain-language paraphrase. Never a quotation. */
  body: string;
  /** Where the idea comes from. 'Return' means original wording. */
  attribution: 'Return' | 'Ouspensky' | 'Krishnamurti';
  /** Link to the source to verify wording and context. Optional for original content. */
  sourceUrl?: string;
  /** Keywords used for local retrieval. */
  topics: string[];
  /** Practice ids this lesson leads to. */
  practiceIds: string[];
}

export type ReasonForExploring =
  | 'curiosity'
  | 'habit'
  | 'relationship'
  | 'suffering'
  | 'meditation'
  | 'meaning'
  | 'own';

export type HelpStyle = 'gentle' | 'direct' | 'quiet' | 'comparative';

export type CueFrequency = 'few' | 'normal' | 'often';

export interface DayWindow {
  /** Minutes from midnight when the personal day starts (e.g. 7:00 = 420). */
  startMinute: number;
  /** Minutes from the start of the personal day when it ends. May exceed 1440 (crossing midnight). */
  lengthMinute: number;
}

export interface QuietPeriod {
  /** Minutes from midnight, 0-1439. */
  startMinute: number;
  endMinute: number;
}

export interface ReminderSettings {
  window: DayWindow;
  quiet: QuietPeriod | null;
  frequency: CueFrequency;
  /** When false, no cue is scheduled and the app still works fully. */
  enabled: boolean;
  /** Show only a generic line on the lock screen. */
  discreetPreviews: boolean;
  vibrate: boolean;
  pauseAll: boolean;
  /** Days on which a personal day with cues may start. 0 is Sunday. */
  weekdays: number[];
  /** Varied times change daily. Fixed times are the ones the person set. */
  timing: 'varied' | 'fixed';
  /** Minutes from midnight, used when timing is 'fixed'. */
  fixedTimes: number[];
  /** One quiet reminder of the evening question. */
  evening: boolean;
}

/** What happened to one cue. No answer means unknown, never failure. */
export interface CueEvent {
  id: string;
  plannedAt: number;
  dayKey: string;
  kind: 'cue' | 'evening';
  practiceId: string;
  answer: 'noticed' | 'later' | 'opened' | null;
  answeredAt: number | null;
}

export interface Consent {
  /** Allow sending the chosen question and approved lesson context to the AI service. */
  aiSharing: boolean;
  /** Allow reading usage data from the device. Not available in this build (see README). */
  phoneUsage: boolean;
  /** Allow Return to remember approved facts for future guidance. */
  memory: boolean;
}

export interface Profile {
  onboardedAt: number | null;
  reason: ReasonForExploring | null;
  reasonOwnText: string;
  /** The person's own description of a recent moment, from onboarding. */
  lastTimeBefore: string;
  lastTimeDid: string;
  lastTimeNoticed: string;
  feelings: string[];
  triedBefore: string[];
  helpStyle: HelpStyle;
  focusText: string;
  preferredPracticeIds: string[];
  /** Index into ONBOARDING_STEPS so an interrupted introduction resumes where it stopped. */
  onboardingStep: number;
  themeMode: 'system' | 'light' | 'dark';
  hapticsOn: boolean;
}

export type EntryKind = 'incident' | 'return' | 'daily' | 'screen_time';

/** What happened straight after closing an app or ending an activity. */
export type NextStep = 'returned' | 'break' | 'drifted' | 'unsure';

/** When the person noticed. 'asked' means only when a question brought it up. */
export type NoticedWhen = 'before' | 'during' | 'after' | 'asked' | 'unsure';

/** The parts of a moment, which the person can put in the order they happened. */
export type EntryPart = 'situation' | 'intention' | 'feeling' | 'thought' | 'action' | 'consequence';

export interface Entry {
  id: string;
  kind: EntryKind;
  createdAt: number;
  /** Logical day key (YYYY-MM-DD) according to the personal day window. */
  dayKey: string;
  /** The person's words for each part. Any part may be empty. */
  situation: string;
  feeling: string;
  thought: string;
  action: string;
  consequence: string;
  intention: string;
  /** Free-form tags chosen by the person, normalised to lowercase. */
  tags: string[];
  /** 'user' for typed entries; 'device' only for an explicit manual log. */
  source: 'user' | 'device' | 'ai';
  practiceId: string | null;
  /** Optional 1-5 ratings. */
  usefulness: number | null;
  difficulty: number | null;
  deleted: boolean;
  /** Chosen on purpose, such as a planned break. Never counted as part of an unwanted pattern. */
  planned: boolean;
  /** Null until answered. Older entries stay unknown. */
  nextStep: NextStep | null;
  nextPlace: string;
  noticedWhen: NoticedWhen | null;
  /** True when a cue led to noticing, false when it was spontaneous, null when unknown. */
  prompted: boolean | null;
  /** Themes the app noticed that the person removed. */
  mutedTags: string[];
  /** The person's own order. Empty means the usual order. */
  partOrder: EntryPart[];
  editedAt: number | null;
  /** True only for the fictional sample journey, which can be removed in one step. */
  sample: boolean;
}

export interface PracticeSession {
  id: string;
  practiceId: string;
  startedAt: number;
  endedAt: number;
  plannedSec: number;
  actualSec: number;
  status: 'completed' | 'stopped_early' | 'skipped';
  /** Answer to the practice's follow-up question, if given. */
  note: string;
  /** Private milestone: attempted, discovery or minute of silence. Never a score. */
  star: boolean;
  /** Urge rating before/after, 0-10, for urge practices. */
  urgeBefore: number | null;
  urgeAfter: number | null;
}

export type LinkStatus = 'suggested' | 'confirmed' | 'unclear' | 'rejected';

export interface PatternDecision {
  key: string;
  status: LinkStatus;
  updatedAt: number;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'companion';
  content: string;
  createdAt: number;
  /** Lesson ids or entry ids used to produce this message, for 'Why do you suggest this?'. */
  sourceIds: string[];
  /** Entries whose content shaped this reply. Deleting one of them removes the reply. */
  entryIds: string[];
}

/** One answer a day about whether the chosen situation came up. */
export interface DayCheck {
  dayKey: string;
  cameUp: 'yes' | 'no' | 'unsure';
  intended: string;
  did: string;
  noticedWhen: NoticedWhen | null;
  prompted: boolean | null;
  followedIntention: boolean | null;
  changedOnPurpose: boolean | null;
  burden: number | null;
  trialId: string | null;
  createdAt: number;
}
