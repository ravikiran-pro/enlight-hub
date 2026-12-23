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
  | 'branch' // questions where each answer decides the next one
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
  /** What is shown while it runs. The lamp by default. */
  visual?: 'breath' | 'point' | 'edges' | 'rest';
  /** Written practices: which part of the moment each box fills in. */
  fields?: Array<{ part: EntryPart; label: string; placeholder: string }>;
  /** Branching questions, for kind 'branch'. */
  branch?: Branch;
  /** Tags put on what is written here. 'dream' keeps it out of patterns. */
  entryTags?: string[];
  /** Guidance that changes during the session, at a fraction of its length. */
  stages?: Array<{ at: number; text: string }>;
  /** Taps with an optional label, for noticing something that comes and goes. */
  tap?: { label: string; kinds: string[] };
  /** Offers the body outline when it ends. */
  body?: boolean;
  /** Works with the phone put away. It vibrates at the end. */
  phoneAway?: boolean;
  /** Something else to offer when this one is uncomfortable. */
  insteadId?: string;
  /** One line of care shown before starting. */
  care?: string;
}

export interface BranchNode {
  ask: string;
  /** A written answer goes into this part of the moment. */
  write?: EntryPart;
  placeholder?: string;
  /** Choices, each leading somewhere. The last one is used when nothing matches. */
  options?: Array<{ label: string; to: string | null }>;
  /** Where a chosen label is kept, if anywhere. */
  part?: EntryPart;
  /** Seconds of quiet looking. */
  hold?: number;
  to?: string | null;
}

export interface Branch {
  start: string;
  nodes: Record<string, BranchNode>;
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
  /** Another way to see it. Required when a teacher is named. */
  contraryView?: string;
  /** What this idea cannot tell you. Required when a teacher is named. */
  limits?: string;
  /** Exactly where in the source the idea is found. */
  sourceNote?: string;
  /** What may be reused from the source. */
  rights?: string;
  review?: {
    /** The day the paraphrase was compared with the source page. */
    comparedOn: string;
    /** Who read and approved it. Null keeps it out of the app. */
    approvedBy: string | null;
  };
}

export type ReasonForExploring =
  | 'curiosity'
  | 'habit'
  | 'relationship'
  | 'suffering'
  | 'meditation'
  | 'meaning'
  | 'own';

export type HelpStyle = 'gentle' | 'direct' | 'quiet' | 'comparative' | 'socratic' | 'challenging';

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
  /** A soft bell with each cue. The phone's own silent mode still wins. */
  chime: boolean;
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
  /** Allow reading usage data from the device. Needs an Android build, not Expo Go. */
  phoneUsage: boolean;
  /** Allow Return to remember approved facts for future guidance. */
  memory: boolean;
}

export interface Profile {
  onboardedAt: number | null;
  reason: ReasonForExploring | null;
  reasonOwnText: string;
  /** The answer to the follow-up question for that reason. */
  detail: string | null;
  scrollStart: string | null;
  /** The person's own description of a recent moment, from onboarding. */
  lastTimeBefore: string;
  lastTimeDid: string;
  lastTimeNoticed: string;
  /** Save that recent moment as the first entry. */
  keepLastTime: boolean;
  feelings: string[];
  triedBefore: string[];
  /** Of those, the ones that made it harder. They are not offered again. */
  madeHarder: string[];
  helpStyle: HelpStyle;
  /** Null until chosen: then the phone's own language decides. */
  language: 'en' | 'ta' | null;
  focusText: string;
  preferredPracticeIds: string[];
  /** The step an interrupted introduction returns to. */
  onboardingAt: string;
  themeMode: 'system' | 'light' | 'dark';
  hapticsOn: boolean;
  sound: SoundSettings;
  /** Show lessons that are still waiting for approval, marked as drafts. */
  showDrafts: boolean;
}

export interface SoundSettings {
  startBell: boolean;
  endBell: boolean;
  /** Minutes between bells. 0 is off. */
  interval: number;
  rain: boolean;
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
  /** Places on the body outline, only when the person marked them. */
  bodyMarks: Record<string, BodyMark>;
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
  /** 'active' while it runs, so an interrupted practice can be picked up again. */
  status: 'active' | 'completed' | 'stopped_early' | 'skipped';
  /** Answer to the practice's follow-up question, if given. */
  note: string;
  /** Private milestone: attempted, discovery or minute of silence. Never a score. */
  star: boolean;
  /** Urge rating before/after, 0-10, for urge practices. */
  urgeBefore: number | null;
  urgeAfter: number | null;
  stopReason: StopReason | null;
  /** How often the person tapped. A record, never a score. */
  taps: number;
  labels: string[];
  /** Did anything carry into the next ordinary task? */
  carried: 'yes' | 'little' | 'no' | 'early' | null;
  approach: Approach | null;
  /** 0 to 10, how much strain it took. */
  strain: number | null;
}

export type StopReason = 'discomfort' | 'sleepy' | 'interrupted' | 'restless' | 'bored' | 'other';

/** Two ways of practising, compared by the person and never ranked by the app. */
export type Approach = 'return' | 'observe';

export type BodyMark = 'neutral' | 'tense' | 'pleasant';

export type LinkStatus = 'suggested' | 'confirmed' | 'unclear' | 'rejected';

export interface PatternDecision {
  key: string;
  status: LinkStatus;
  updatedAt: number;
  /** The person's own wording. It replaces the generated sentence everywhere. */
  wording: string;
  /** Moments the person added as exceptions. */
  exceptionIds: string[];
  /** Where they think it really starts. This decides the next practice. */
  firstMoment: FirstMoment | null;
}

export type FirstMoment = 'work' | 'reply' | 'bored' | 'open' | 'tense';

/** Which kind of weekly review was shown, and whether it changed anything. */
export interface ReviewView {
  weekKey: string;
  version: 'plain' | 'pattern';
  practiceId: string | null;
  changed: 'yes' | 'no' | 'unsure' | null;
  createdAt: number;
}

export interface VoiceNote {
  id: string;
  entryId: string;
  /** File name in the app's own voice folder. */
  file: string;
  seconds: number;
  createdAt: number;
}

/** A discovery looked at again after about a month. */
export interface Revisit {
  /** The session or moment it belongs to. */
  targetId: string;
  answer: 'same' | 'changed' | 'later';
  note: string;
  createdAt: number;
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
  /** Which day of the experiment this answer belongs to. */
  trialDay: number | null;
  createdAt: number;
}
