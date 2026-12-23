import { getPractice } from './practices';
import type { Entry } from './types';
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
    ...partial,
  };
}

/** What to call an entry in a list. Uses the person's words first, then the practice it came from. */
export function entryTitle(e: Entry): string {
  if (e.situation) return e.situation;
  if (e.action) return e.action;
  const practice = e.practiceId ? getPractice(e.practiceId) : undefined;
  return practice ? t(practice.title) : t('Untitled moment');
}
