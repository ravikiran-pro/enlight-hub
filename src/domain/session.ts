import { getPractice } from './practices';
import type { Practice, PracticeSession, StopReason } from './types';
import { t } from '../i18n';

export function newSession(p: Partial<PracticeSession> & Pick<PracticeSession, 'id' | 'practiceId' | 'startedAt'>): PracticeSession {
  return {
    endedAt: p.startedAt,
    plannedSec: 0,
    actualSec: 0,
    status: 'active',
    note: '',
    star: false,
    urgeBefore: null,
    urgeAfter: null,
    stopReason: null,
    taps: 0,
    labels: [],
    carried: null,
    approach: null,
    strain: null,
    ...p,
  };
}

export const STOP_REASONS: Array<{ id: StopReason; label: string }> = [
  { id: 'discomfort', label: 'It was uncomfortable' },
  { id: 'sleepy', label: 'Sleepy' },
  { id: 'interrupted', label: 'I was interrupted' },
  { id: 'restless', label: 'Restless' },
  { id: 'bored', label: 'Bored' },
  { id: 'other', label: 'Something else' },
];

/** What to offer after stopping early. Each reason leads somewhere different, and none is a failure. */
export function afterStopping(session: PracticeSession): { practiceId: string; reason: string } | null {
  if (session.status !== 'stopped_early' || !session.stopReason) return null;
  const practice = getPractice(session.practiceId);
  switch (session.stopReason) {
    case 'discomfort':
      return { practiceId: practice?.insteadId ?? 'sound-silence', reason: t('The last practice was uncomfortable. Listening to sounds asks nothing of the body.') };
    case 'sleepy':
      return { practiceId: 'walking', reason: t('You were sleepy last time. Try one on your feet, or at another hour.') };
    case 'restless':
      return { practiceId: 'stillness', reason: t('You stopped because you were restless. Watch one urge to move, then move freely.') };
    case 'bored':
      return { practiceId: 'boredom', reason: t('Boredom ended the last one. Look at boredom itself for a minute.') };
    case 'interrupted':
      return practice ? { practiceId: practice.id, reason: t('You were interrupted last time. It is here if you want to try again.') } : null;
    default:
      return null;
  }
}

/** The guidance line to show at this moment of a session. */
export function stageAt(practice: Practice, elapsedSec: number, plannedSec: number): string | null {
  if (!practice.stages?.length || plannedSec <= 0) return null;
  const done = elapsedSec / plannedSec;
  let text: string | null = null;
  for (const s of practice.stages) if (done >= s.at) text = s.text;
  return text;
}

/** Plain words for a session, such as “Sat 7 of 30 minutes · restless”. */
export function describeLength(s: PracticeSession): string {
  const minutes = (sec: number) => (sec < 60 ? t('{n} sec', { n: Math.round(sec) }) : t('{n} min', { n: Math.round(sec / 60) }));
  if (s.plannedSec > 0 && s.status === 'stopped_early') return t('{a} of {b}', { a: minutes(s.actualSec), b: minutes(s.plannedSec) });
  return s.actualSec > 0 ? minutes(s.actualSec) : t('Done');
}
