import { MINUTES_PER_DAY, dateKey, isInQuiet, logicalDayKey, minuteOfDay, planCues } from './time';
import type { CueEvent, ReminderSettings } from './types';

/** Short exercises that are complete inside a notification. */
export const CUES: Array<{ title: string; body: string; practiceId: string }> = [
  { title: 'A moment to notice', body: 'Feel your feet as you continue what you’re doing.', practiceId: 'door-anchor' },
  { title: 'Before you reply', body: 'Take one slow breath. Then decide what you want to do.', practiceId: 'impulse-pause' },
  { title: 'Still here?', body: 'Notice where your attention is right now, without changing it.', practiceId: 'thought-observation' },
  { title: 'Look up', body: 'Name one thing you can see, then go back to what you were doing.', practiceId: 'door-anchor' },
];

export const HORIZON_DAYS = 7;
export const SNOOZE_MINUTES = 20;
const MIN_SPACING = 75;
const DAILY_CAP = 6;

export interface PlannedCue {
  id: string;
  at: Date;
  dayKey: string;
  kind: CueEvent['kind'];
  practiceId: string;
  title: string;
  body: string;
}

/** The same day always gives the same times, so opening the app never reshuffles them. */
function seeded(text: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
}

/**
 * Every cue from now for the next days, starting with the personal day already in
 * progress: at 12.30 am in a day that runs from 4 pm to 3 am, tonight still counts.
 * Nothing in the past is returned, so missed cues can never arrive in a burst.
 */
export function planSchedule(settings: ReminderSettings, now: Date, options: { days?: number; dailyLimit?: number } = {}): PlannedCue[] {
  if (!settings.enabled || settings.pauseAll) return [];
  const days = options.days ?? HORIZON_DAYS;
  const limit = Math.min(options.dailyLimit ?? DAILY_CAP, DAILY_CAP);
  const { startMinute, lengthMinute } = settings.window;
  const out: PlannedCue[] = [];

  const [y, m, d] = logicalDayKey(now, startMinute).split('-').map(Number) as [number, number, number];
  for (let i = 0; i < days; i++) {
    const base = new Date(y, m - 1, d + i);
    if (!settings.weekdays.includes(base.getDay())) continue;
    const dayKey = dateKey(base);
    // Local date parts keep the clock time right when the time zone or daylight saving changes.
    const toDate = (minute: number) => {
      const next = minute < startMinute ? 1 : 0;
      return new Date(base.getFullYear(), base.getMonth(), base.getDate() + next, Math.floor(minute / 60), minute % 60);
    };

    const minutes = settings.timing === 'fixed'
      ? fixedMinutes(settings)
      : planCues({ window: settings.window, quiet: settings.quiet, frequency: settings.frequency, minSpacingMin: MIN_SPACING, dailyCap: DAILY_CAP, random: seeded(dayKey) });

    minutes.slice(0, limit).forEach((minute, n) => {
      const at = toDate(minute);
      const cue = CUES[(base.getDate() + n) % CUES.length]!;
      if (at > now) out.push({ id: `cue-${dayKey}-${minute}`, at, dayKey, kind: 'cue', ...cue });
    });

    if (settings.evening) {
      const minute = (startMinute + Math.max(0, lengthMinute - 90)) % MINUTES_PER_DAY;
      const at = toDate(minute);
      if (at > now && !isInQuiet(minute, settings.quiet)) {
        out.push({ id: `evening-${dayKey}`, at, dayKey, kind: 'evening', practiceId: 'evening-review', title: 'One question about today', body: 'Pick one moment. It takes a few seconds.' });
      }
    }
  }
  return out.sort((a, b) => a.at.getTime() - b.at.getTime());
}

function fixedMinutes(s: ReminderSettings): number[] {
  const into = (minute: number) => (minute - s.window.startMinute + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  return [...new Set(s.fixedTimes)]
    .filter((minute) => !isInQuiet(minute, s.quiet) && into(minute) <= s.window.lengthMinute)
    .sort((a, b) => into(a) - into(b));
}

/** When a snoozed cue may return, or null if that would fall in quiet hours. */
export function snoozeUntil(now: Date, settings: ReminderSettings): Date | null {
  const at = new Date(now.getTime() + SNOOZE_MINUTES * 60_000);
  return settings.pauseAll || isInQuiet(minuteOfDay(at), settings.quiet) ? null : at;
}

/** True when the last five cues all passed without an answer. The app then offers fewer, never more. */
export function shouldOfferFewer(cues: CueEvent[], settings: ReminderSettings, now: number): boolean {
  if (!settings.enabled || settings.pauseAll || settings.timing === 'fixed' || settings.frequency === 'few') return false;
  const past = cues.filter((c) => c.kind === 'cue' && c.plannedAt <= now).sort((a, b) => b.plannedAt - a.plannedAt).slice(0, 5);
  return past.length === 5 && past.every((c) => c.answer === null);
}

export function fewer(settings: ReminderSettings): ReminderSettings {
  return { ...settings, frequency: settings.frequency === 'often' ? 'normal' : 'few' };
}
