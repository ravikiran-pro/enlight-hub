import { getPractice } from './practices';
import type { Entry, EntryPart } from './types';
import { t } from '../i18n';

/** A complete entry from a few known parts. Unknown stays unknown: nothing is guessed. */
export function newEntry(partial: Partial<Entry> & Pick<Entry, 'id' | 'kind' | 'createdAt' | 'dayKey'>): Entry {
  return {
    situation: '',
    feeling: '',
    thought: '',
    action: '',
    consequence: '',
    intention: '',
    tags: [],
    source: 'user',
    practiceId: null,
    usefulness: null,
    difficulty: null,
    deleted: false,
    sample: false,
    planned: false,
    nextStep: null,
    nextPlace: '',
    noticedWhen: null,
    prompted: null,
    mutedTags: [],
    bodyMarks: {},
    partOrder: [],
    editedAt: null,
    ...partial,
  };
}

/** What to call an entry in a list. Uses the person's words first, then the practice it came from. */
export function entryTitle(e: Entry): string {
  if (e.situation) return e.situation;
  if (e.action) return e.action;
  if (e.kind === 'return') return t('Noticed on your own');
  const practice = e.practiceId ? getPractice(e.practiceId) : undefined;
  return practice ? t(practice.title) : t('Untitled moment');
}

export const PART_LABEL: Record<EntryPart, string> = {
  situation: 'What was happening',
  intention: 'What you were hoping for',
  feeling: 'What you felt',
  thought: 'What you thought',
  action: 'What you did',
  consequence: 'What came after',
};

const DEFAULT_ORDER: EntryPart[] = ['situation', 'intention', 'feeling', 'thought', 'action', 'consequence'];

/** The parts in the person's order, with anything missing added in the usual place. */
export function orderedParts(e: Pick<Entry, 'partOrder'>): EntryPart[] {
  return [...e.partOrder, ...DEFAULT_ORDER.filter((p) => !e.partOrder.includes(p))];
}

/** Move one part up or down. Returns the full order. */
export function movePart(e: Pick<Entry, 'partOrder'>, part: EntryPart, by: -1 | 1): EntryPart[] {
  const order = orderedParts(e);
  const from = order.indexOf(part);
  const to = from + by;
  if (to < 0 || to >= order.length) return order;
  [order[from], order[to]] = [order[to]!, order[from]!];
  return order;
}
