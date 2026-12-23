import { newEntry } from './entry';
import { t } from '../i18n';
import type { Entry } from './types';

export interface Target {
  id: string;
  label: string;
  /** Opens the app on a phone that has it. */
  link: string | null;
}

export const TARGETS: Target[] = [
  { id: 'instagram', label: 'Instagram', link: 'instagram://app' },
  { id: 'whatsapp', label: 'WhatsApp', link: 'whatsapp://send' },
  { id: 'youtube', label: 'YouTube', link: 'https://www.youtube.com/' },
  { id: 'facebook', label: 'Facebook', link: 'fb://feed' },
  { id: 'x', label: 'X', link: 'twitter://timeline' },
  { id: 'other', label: 'Another app', link: null },
];

export const LENGTHS = [2, 5, 10, 20];

/** The intention, kept as a planned moment until the person says how it went. */
export function purposeEntry(p: { id: string; now: number; dayKey: string; app: string; reason: string; minutes: number }): Entry {
  return newEntry({
    id: p.id,
    kind: 'incident',
    createdAt: p.now,
    dayKey: p.dayKey,
    situation: t('Opened {app} on purpose', { app: p.app }),
    intention: `${p.reason.trim()} (${t('{n} min', { n: p.minutes })})`,
    planned: true,
    noticedWhen: 'before',
    prompted: false,
  });
}

export type Outcome = 'done' | 'longer' | 'left';

/** How it went. Staying longer makes it an ordinary moment that the map may use. */
export function closePurpose(e: Entry, outcome: Outcome): Entry {
  if (outcome === 'done') return { ...e, action: t('Did what I came for'), nextStep: 'returned' };
  if (outcome === 'left') return { ...e, action: t('Decided not to open it'), nextStep: 'returned' };
  return { ...e, action: t('Stayed longer than I meant to'), nextStep: 'drifted', planned: false };
}
