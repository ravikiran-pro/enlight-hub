import { t } from '../i18n';
import type { Entry, FirstMoment, LinkStatus, PatternDecision } from './types';

/**
 * Words the person writes, mapped to a small shared vocabulary of tags.
 * Matching is deliberately simple and visible: every tag can be traced back
 * to a word in an entry the person wrote.
 */
/** Tamil word stems. Endings change a lot in Tamil, so the beginning of a word is enough. */
const TAMIL: Record<string, RegExp> = {
  scroll: /ஸ்க்ரோல|ரீல்ஸ|இன்ஸ்டா|யூடியூப|ஃபீட/,
  reply: /பதில(?!ா)|செய்தி|மெசேஜ|அனுப்பி/,
  work: /வேலை|அலுவலக|சிக்கி|திட்டப்பணி/,
  friend: /நண்ப|தோழ|குடும்ப|மனைவி|கணவ|அம்மா|அப்பா/,
  bored: /சலிப்ப|போர் ?அடி|சும்மா/,
  restless: /அமைதியின்|படபடப்ப/,
  tense: /இறுக்க|பதற்ற|டென்ஷன/,
  phone: /ஃபோன|போனை|போனில|போன்(?!ற)|மொபைல|செயலிய?/,
  interrupt: /குறுக்கிட/,
  avoid: /தள்ளிப் ?போ|ஒத்தி ?வை/,
  fear: /பயம்|பயந்|பயமா|கவலை/,
  urge: /உந்துதல|ஆசை/,
};

const VOCABULARY: Array<{ tag: string; words: string[] }> = [
  { tag: 'scroll', words: ['scroll', 'scrolled', 'scrolling', 'feed', 'reels', 'reel', 'instagram', 'tiktok', 'youtube', 'shorts'] },
  { tag: 'reply', words: ['reply', 'replied', 'replying', 'send', 'sent', 'message', 'messages', 'text', 'texted'] },
  { tag: 'work', words: ['work', 'task', 'stuck', 'deadline', 'project', 'report'] },
  { tag: 'friend', words: ['friend', 'friends', 'partner', 'colleague', 'family', 'someone'] },
  { tag: 'bored', words: ['bored', 'boredom', 'empty', 'nothing'] },
  { tag: 'restless', words: ['restless', 'fidget', 'fidgety', 'agitated', 'antsy'] },
  { tag: 'tense', words: ['tense', 'tight', 'clench', 'clenched', 'anxious', 'anxiety'] },
  { tag: 'phone', words: ['phone', 'screen', 'app', 'apps'] },
  { tag: 'interrupt', words: ['interrupt', 'interrupted', 'interrupting', 'cut off'] },
  { tag: 'avoid', words: ['avoid', 'avoided', 'avoiding', 'procrastinate', 'postpone', 'delayed'] },
  { tag: 'fear', words: ['fear', 'afraid', 'worried', 'worry'] },
  { tag: 'urge', words: ['urge', 'craving', 'wanted to', 'impulse'] },
];

/** Derive tags from free text. Returns sorted unique tags. */
export function deriveTags(text: string): string[] {
  const lower = text.toLowerCase();
  const found = new Set<string>();
  for (const { tag, words } of VOCABULARY) {
    if (TAMIL[tag]?.test(lower)) {
      found.add(tag);
      continue;
    }
    for (const w of words) {
      const re = new RegExp(`(^|[^a-z])${w.replace(/\s+/g, '\\s+')}([^a-z]|$)`);
      if (re.test(lower)) {
        found.add(tag);
        break;
      }
    }
  }
  return [...found].sort();
}

/** Context tags come from what led up to the moment; behaviour tags from what happened. */
type Themed = Pick<Entry, 'situation' | 'feeling' | 'thought' | 'intention' | 'tags' | 'mutedTags'>;

export function contextTags(e: Themed): string[] {
  return uniq([...deriveTags([e.situation, e.feeling, e.thought, e.intention].join(' ')), ...e.tags]).filter((x) => !e.mutedTags.includes(x));
}

/** Every theme on a moment: read from the words, or added by the person, minus the ones they removed. */
export function themesOf(e: Themed & Pick<Entry, 'action' | 'consequence' | 'nextPlace'>): string[] {
  return uniq([...contextTags(e), ...behaviourTags(e)]).sort();
}

export function behaviourTags(e: Pick<Entry, 'action' | 'consequence' | 'nextPlace' | 'mutedTags'>): string[] {
  return deriveTags([e.action, e.consequence, e.nextPlace].join(' ')).filter((x) => !e.mutedTags.includes(x));
}

function uniq<T>(xs: T[]): T[] {
  return [...new Set(xs)];
}

export interface PatternCard {
  /** Stable key used to store the person's decision about this pattern. */
  key: string;
  context: string;
  behaviour: string;
  /** Entries where the context appeared. */
  contextCount: number;
  /** Entries where the context and the behaviour both appeared. */
  matchCount: number;
  /** Entries where the context appeared without the behaviour. */
  exceptionEntryIds: string[];
  /** Moments with this context that the person planned. Listed, never counted. */
  plannedEntryIds: string[];
  /** Entries that show the pattern. */
  exampleEntryIds: string[];
  status: LinkStatus;
  /** The person's own wording, or a plain description that never claims a cause. */
  sentence: string;
  reworded: boolean;
  firstMoment: FirstMoment | null;
}

/** Minimum number of supporting entries before a pattern is shown at all. */
export const MIN_SUPPORT = 2;

/**
 * Derive pattern cards from the person's entries. Nothing is stored here:
 * deleting an entry removes its contribution the next time this runs.
 * The person's decisions (confirmed, unclear, rejected) are applied by key.
 */
export function derivePatterns(entries: Entry[], decisions: PatternDecision[]): PatternCard[] {
  // A typed screen-time total says how long, not what happened, so it is not evidence.
  // Planned moments are the person's own choice: they are listed but never counted.
  // Dreams are kept for the person and never analysed.
  const recorded = entries.filter((e) => !e.deleted && e.kind !== 'screen_time' && !e.tags.includes('dream'));
  const live = recorded.filter((e) => !e.planned);
  const planned = recorded.filter((e) => e.planned);
  const decisionByKey = new Map(decisions.map((d) => [d.key, d]));

  // Each (context, behaviour) pair collects the entries where both appear.
  const byKey = new Map<string, { context: string; behaviour: string; matched: string[] }>();

  for (const e of live) {
    const ctx = contextTags(e);
    const beh = behaviourTags(e);
    for (const c of ctx) {
      for (const b of beh) {
        if (c === b) continue;
        const key = `${c}->${b}`;
        const slot = byKey.get(key) ?? { context: c, behaviour: b, matched: [] };
        slot.matched.push(e.id);
        byKey.set(key, slot);
      }
    }
  }

  const cards: PatternCard[] = [];
  for (const [key, slot] of byKey) {
    const decision = decisionByKey.get(key);
    // An exception the person added counts as evidence, even if its words did not match.
    const added = live.filter((e) => decision?.exceptionIds.includes(e.id)).map((e) => e.id);
    const matched = uniq(slot.matched).filter((id) => !added.includes(id));
    if (matched.length < MIN_SUPPORT) continue;
    const contextIds = uniq([...live.filter((e) => contextTags(e).includes(slot.context)).map((e) => e.id), ...added]);
    cards.push({
      key,
      context: slot.context,
      behaviour: slot.behaviour,
      contextCount: contextIds.length,
      matchCount: matched.length,
      exceptionEntryIds: contextIds.filter((id) => !matched.includes(id)),
      plannedEntryIds: planned.filter((e) => contextTags(e).includes(slot.context)).map((e) => e.id),
      exampleEntryIds: matched,
      status: decision?.status ?? 'suggested',
      firstMoment: decision?.firstMoment ?? null,
      reworded: Boolean(decision?.wording.trim()),
      sentence: decision?.wording.trim() || describeObservation(slot.context, slot.behaviour, matched.length, contextIds.length),
    });
  }

  return cards
    .filter((c) => c.status !== 'rejected')
    .sort((a, b) => b.matchCount / b.contextCount - a.matchCount / a.contextCount || b.matchCount - a.matchCount);
}

/** Keys of patterns the person rejected, so the UI can offer to restore them. */
export function rejectedPatternKeys(decisions: PatternDecision[]): string[] {
  return decisions.filter((d) => d.status === 'rejected').map((d) => d.key);
}

export function describeObservation(context: string, behaviour: string, matches: number, contextTotal: number): string {
  return t('In {n} of the {total} moments that mention “{a}”, “{b}” also appears. This is an observation, not a cause.', {
    n: matches,
    total: contextTotal,
    a: labelOf(context),
    b: labelOf(behaviour),
  });
}

export function labelOf(tag: string): string {
  switch (tag) {
    case 'scroll': return t('scrolling');
    case 'reply': return t('replying');
    case 'work': return t('work');
    case 'friend': return t('a friend');
    case 'bored': return t('boredom');
    case 'restless': return t('restlessness');
    case 'tense': return t('tension');
    case 'phone': return t('the phone');
    case 'interrupt': return t('interrupting');
    case 'avoid': return t('avoidance');
    case 'fear': return t('fear');
    case 'urge': return t('an urge');
    default: return tag;
  }
}

/** Where a pattern may really start. */
export const FIRST_MOMENTS: Array<{ id: FirstMoment; label: string }> = [
  { id: 'work', label: 'Getting stuck on something' },
  { id: 'reply', label: 'Just after I reply' },
  { id: 'bored', label: 'Nothing to do' },
  { id: 'tense', label: 'Feeling tense' },
  { id: 'open', label: 'Opening it without a reason' },
];

/**
 * Decide which practice the pattern points to. What came before decides first:
 * scrolling after difficult work needs a next step, scrolling after a reply needs
 * a pause at the moment of sending.
 */
export function experimentFor(card: Pick<PatternCard, 'context' | 'behaviour'> & { firstMoment?: FirstMoment | null }): string {
  const { behaviour } = card;
  if (card.firstMoment === 'open') return 'intention-before-opening';
  const context = card.firstMoment ?? card.context;
  if (context === 'work' || context === 'avoid') return 'next-action';
  if (context === 'interrupt' || behaviour === 'interrupt') return 'urge-to-interrupt';
  if (context === 'reply' || context === 'friend' || behaviour === 'reply') return 'after-send';
  if (['restless', 'bored', 'urge', 'tense'].includes(context)) return 'urge-observation';
  if (behaviour === 'scroll' || behaviour === 'phone') return 'intention-before-opening';
  return 'counterexample';
}
