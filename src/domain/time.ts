import { t } from '../i18n';
import type { CueFrequency, DayWindow, QuietPeriod } from './types';

export const MINUTES_PER_DAY = 24 * 60;

export function pad(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}

export function dateKey(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/**
 * The logical day an instant belongs to. A personal day that starts at
 * `startMinute` means that an entry at 01:00 belongs to the previous day when
 * the day starts at 16:00. Uses local time.
 */
export function logicalDayKey(at: Date, startMinute: number): string {
  const shifted = new Date(at.getTime() - startMinute * 60_000);
  return dateKey(shifted);
}

/** Minutes since the personal day began, 0 to 1439. */
export function minutesIntoDay(at: Date, startMinute: number): number {
  return (minuteOfDay(at) - startMinute + MINUTES_PER_DAY) % MINUTES_PER_DAY;
}

/** From four hours before the personal day ends until three hours after it. */
export function isEvening(at: Date, window: DayWindow): boolean {
  const m = minutesIntoDay(at, window.startMinute);
  return m >= Math.max(0, window.lengthMinute - 240) && m < window.lengthMinute + 180;
}

export function minuteOfDay(at: Date): number {
  return at.getHours() * 60 + at.getMinutes();
}

/** Is `minute` (0-1439) inside a quiet period, including periods that cross midnight? */
export function isInQuiet(minute: number, quiet: QuietPeriod | null): boolean {
  if (!quiet) return false;
  const m = ((minute % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  const { startMinute: s, endMinute: e } = quiet;
  if (s === e) return false;
  if (s < e) return m >= s && m < e;
  return m >= s || m < e;
}

export function formatMinute(minute: number): string {
  const m = ((minute % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  const h = Math.floor(m / 60);
  const min = m % 60;
  return `${pad(h)}:${pad(min)}`;
}

const CUE_COUNT: Record<CueFrequency, number> = { few: 2, normal: 4, often: 6 };

export interface CueInput {
  window: DayWindow;
  quiet: QuietPeriod | null;
  frequency: CueFrequency;
  /** Minimum minutes between two cues. */
  minSpacingMin?: number;
  /** Maximum cues per personal day regardless of frequency. */
  dailyCap?: number;
  /** Random source in [0, 1). Injected so schedules are deterministic in tests. */
  random?: () => number;
}

/**
 * Plan cue times (minutes from midnight) for one personal day.
 *
 * - Cues are spread inside the waking window, never inside quiet hours.
 * - Cues are at least `minSpacingMin` apart.
 * - Never more than `dailyCap` cues, and never a burst of missed cues: the
 *   planner returns fewer cues rather than squeezing them together.
 * - The window may cross midnight; returned minutes are always 0-1439.
 */
export function planCues(input: CueInput): number[] {
  const { window, quiet, frequency } = input;
  const minSpacing = input.minSpacingMin ?? 75;
  const cap = input.dailyCap ?? 6;
  const random = input.random ?? Math.random;
  const target = Math.min(CUE_COUNT[frequency], cap);
  if (window.lengthMinute <= 0 || target <= 0) return [];

  // Divide the window into equal slots and jitter one candidate per slot.
  // Candidates that fall in quiet hours or too close to the last cue are dropped.
  const slot = window.lengthMinute / target;
  const picked: number[] = [];
  for (let i = 0; i < target; i++) {
    const offset = (i + 0.15 + random() * 0.7) * slot;
    const absolute = window.startMinute + offset;
    const minute = Math.round(absolute) % MINUTES_PER_DAY;
    if (isInQuiet(minute, quiet)) continue;
    const last = picked[picked.length - 1];
    if (last !== undefined) {
      const gap = minute >= last ? minute - last : minute + MINUTES_PER_DAY - last;
      if (gap < minSpacing) continue;
    }
    picked.push(minute);
  }
  return picked;
}

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** A day key as people say it: Today, Yesterday, or Tue 22 Dec. */
export function formatDay(dayKey: string, todayKey?: string): string {
  const [y, m, d] = dayKey.split('-').map(Number) as [number, number, number];
  const date = new Date(y, m - 1, d);
  if (todayKey) {
    if (dayKey === todayKey) return t('Today');
    const [ty, tm, td] = todayKey.split('-').map(Number) as [number, number, number];
    if (dayKey === dateKey(new Date(ty, tm - 1, td - 1))) return t('Yesterday');
  }
  return `${t(DAY_NAMES[date.getDay()]!)} ${d} ${t(MONTH_NAMES[m - 1]!)}`;
}
