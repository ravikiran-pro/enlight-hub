import type { DayCheck } from '../domain/types';

export const CAME_UP = [
  { id: 'yes', label: 'Yes' },
  { id: 'no', label: 'No' },
  { id: 'unsure', label: 'Not sure' },
] as const;

/** An empty answer for a day. Unknown parts stay unknown. */
export function emptyCheck(dayKey: string, cameUp: DayCheck['cameUp'], now = Date.now()): DayCheck {
  return { dayKey, cameUp, intended: '', did: '', noticedWhen: null, prompted: null, followedIntention: null, changedOnPurpose: null, burden: null, trialId: null, trialDay: null, createdAt: now };
}
