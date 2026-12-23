import { getExperimentDef, type Experiment } from './experiments';
import { t } from '../i18n';
import type { CueEvent, DayCheck, Entry, PracticeSession } from './types';

/**
 * A summary a tester can share. Only numbers and practice names the app wrote. It never
 * contains anything the person typed, any date, or any pattern.
 */
export function trialSummary(input: { entries: Entry[]; sessions: PracticeSession[]; cues: CueEvent[]; dayChecks: DayCheck[]; experiments: Experiment[]; now: number; practiceTitle: (id: string) => string | undefined }): string[] {
  const entries = input.entries.filter((e) => !e.sample && !e.deleted);
  const done = input.sessions.filter((s) => s.status === 'completed' || s.status === 'stopped_early');
  const cues = input.cues.filter((c) => c.plannedAt <= input.now);
  const days = new Set([...entries.map((e) => e.dayKey), ...input.dayChecks.map((d) => d.dayKey), ...cues.filter((c) => c.answer).map((c) => c.dayKey)]);
  const when = (w: Entry['noticedWhen']) => entries.filter((e) => e.noticedWhen === w).length;
  const lines = [
    t('Days with something recorded: {n}', { n: days.size }),
    t('Moments: {n}', { n: entries.length }),
    t('Noticed before: {a}, during: {b}, after: {c}', { a: when('before'), b: when('during'), c: when('after') }),
    t('Practices finished: {a}, stopped early: {b}', { a: done.filter((s) => s.status === 'completed').length, b: done.filter((s) => s.status === 'stopped_early').length }),
    t('Reminders sent: {a}, “I noticed”: {b}, later: {c}, no answer: {d}', { a: cues.length, b: cues.filter((c) => c.answer === 'noticed').length, c: cues.filter((c) => c.answer === 'later').length, d: cues.filter((c) => !c.answer).length }),
  ];
  const counts = new Map<string, number>();
  for (const s of done) counts.set(s.practiceId, (counts.get(s.practiceId) ?? 0) + 1);
  const top = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 3).flatMap(([id, n]) => {
    const title = input.practiceTitle(id);
    return title ? [`${t(title)} (${n})`] : [];
  });
  if (top.length) lines.push(t('Most used practices: {list}', { list: top.join(', ') }));
  for (const x of input.experiments) {
    const def = getExperimentDef(x.defId);
    if (def) lines.push(t('Experiment “{title}”: {status}, {n} days answered', { title: t(def.title), status: t(x.status), n: input.dayChecks.filter((d) => d.trialId === x.id).length }));
  }
  const burden = input.dayChecks.flatMap((d) => (d.burden === null ? [] : [d.burden]));
  if (burden.length) lines.push(t('How much of a burden it was, on average: {n}', { n: Math.round((burden.reduce((a, b) => a + b, 0) / burden.length) * 10) / 10 }));
  return lines;
}
