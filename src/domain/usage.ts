/** One stretch of time with an app in front, as the phone reports it. */
export interface AppUse {
  app: string;
  label: string;
  start: number;
  end: number;
}

/** What is kept: one total per app and day. The single stretches are never stored. */
export interface UsageTotal {
  dayKey: string;
  app: string;
  label: string;
  minutes: number;
  opens: number;
}

/** Coming back within this time is the same visit, not a new one. */
const SAME_VISIT_MS = 30_000;

export function totals(uses: AppUse[], dayKey: string): UsageTotal[] {
  const by = new Map<string, { label: string; ms: number; opens: number; lastEnd: number }>();
  for (const u of [...uses].sort((a, b) => a.start - b.start)) {
    const x = by.get(u.app) ?? { label: u.label, ms: 0, opens: 0, lastEnd: -Infinity };
    x.ms += Math.max(0, u.end - u.start);
    if (u.start - x.lastEnd > SAME_VISIT_MS) x.opens++;
    x.lastEnd = u.end;
    by.set(u.app, x);
  }
  return [...by].map(([app, x]) => ({ dayKey, app, label: x.label, minutes: Math.round(x.ms / 60_000), opens: x.opens })).filter((x) => x.minutes > 0 || x.opens > 1).sort((a, b) => b.minutes - a.minutes || b.opens - a.opens);
}

/** Minutes with any app in front for each hour from `from`, for a simple strip. */
export function perHour(uses: AppUse[], from: number, hours: number): number[] {
  const HOUR = 3_600_000;
  return Array.from({ length: hours }, (_, i) => {
    const a = from + i * HOUR;
    return Math.round(uses.reduce((n, u) => n + Math.max(0, Math.min(u.end, a + HOUR) - Math.max(u.start, a)), 0) / 60_000);
  });
}

/** Many short looks at one app, which is often a hand moving by itself. An observation, never a verdict. */
export function shortVisits(uses: AppUse[]): { label: string; times: number } | null {
  const by = new Map<string, { label: string; times: number }>();
  for (const u of uses) {
    if (u.end - u.start > 60_000) continue;
    const x = by.get(u.app) ?? { label: u.label, times: 0 };
    x.times++;
    by.set(u.app, x);
  }
  const top = [...by.values()].sort((a, b) => b.times - a.times)[0];
  return top && top.times >= 5 ? top : null;
}
