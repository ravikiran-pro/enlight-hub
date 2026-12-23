import { getPractice, PRACTICES } from './practices';
import { derivePatterns, experimentFor, labelOf, themesOf, type PatternCard } from './patterns';
import { t } from '../i18n';
import { avoidedPractices } from './onboarding';
import { afterStopping } from './session';
import type { Entry, PatternDecision, Practice, PracticeSession, Profile } from './types';

export interface TodayChoice {
  practice: Practice;
  /** The reason shown to the person. Always grounded in something they wrote or chose. */
  reason: string;
  alternatives: Practice[];
  /** Pattern this choice came from, if any. */
  fromPatternKey: string | null;
}

/**
 * Choose today's single experiment.
 *
 * Priority:
 * 1. Why the last practice was stopped, if it was, in the last two days.
 * 2. What the person said happened after a moment in the last two days.
 * 3. A pattern the person has not rejected, if it points to a practice.
 * 4. A practice from their starting plan that they have not done recently.
 * 5. A neutral attention practice.
 *
 * `recentPracticeIds` are excluded so the choice does not repeat unless nothing else is available.
 */
export function chooseToday(input: {
  profile: Profile;
  entries: Entry[];
  decisions: PatternDecision[];
  recentPracticeIds: string[];
  /** The practice the person asked to swap away from today, if any. */
  skippedPracticeId?: string | null;
  now?: number;
  /** The newest finished session. */
  lastSession?: PracticeSession | null;
}): TodayChoice {
  const { profile, entries, decisions, recentPracticeIds, skippedPracticeId } = input;
  const exclude = new Set([...avoidedPractices(profile), ...recentPracticeIds, ...(skippedPracticeId ? [skippedPracticeId] : [])]);
  const patterns = derivePatterns(entries, decisions);

  const now = input.now ?? Date.now();
  const last = input.lastSession;
  const stopped = last && now - last.endedAt <= TWO_DAYS ? afterStopping(last) : null;
  const stoppedPractice = stopped ? getPractice(stopped.practiceId) : undefined;
  if (stopped && stoppedPractice && stopped.practiceId !== skippedPracticeId) {
    return { practice: stoppedPractice, reason: stopped.reason, alternatives: alternativesFor(stoppedPractice, exclude), fromPatternKey: null };
  }

  const answerChoice = fromLatestAnswer(entries, exclude, now);
  if (answerChoice) return answerChoice;

  const patternChoice = firstPatternChoice(patterns, exclude);
  if (patternChoice) return patternChoice;

  const planPractice = profile.preferredPracticeIds
    .map((id) => getPractice(id))
    .find((p): p is Practice => !!p && !exclude.has(p.id));
  if (planPractice) {
    return {
      practice: planPractice,
      reason: t('From the plan you confirmed at the start.'),
      alternatives: alternativesFor(planPractice, exclude),
      fromPatternKey: null,
    };
  }

  const fallback = PRACTICES.find((p) => p.id === 'first-reading' && !exclude.has(p.id))
    ?? PRACTICES.find((p) => p.phase === 'First app' && !exclude.has(p.id))
    ?? PRACTICES[0]!;
  return {
    practice: fallback,
    reason: t('A simple attention exercise you can try anywhere.'),
    alternatives: alternativesFor(fallback, exclude),
    fromPatternKey: null,
  };
}

const TWO_DAYS = 2 * 24 * 60 * 60 * 1000;

/** The newest answer about what happened next decides tomorrow's practice. A chosen break changes nothing. */
function fromLatestAnswer(entries: Entry[], exclude: Set<string>, now: number): TodayChoice | null {
  const latest = entries
    .filter((e) => !e.deleted && !e.sample && !e.planned && e.nextStep !== null && now - e.createdAt <= TWO_DAYS)
    .sort((a, b) => b.createdAt - a.createdAt)[0];
  if (!latest || latest.nextStep !== 'drifted') return null;
  const themes = themesOf(latest);
  const place = latest.nextPlace.trim();
  const work = themes.includes('work') || themes.includes('avoid');
  const id = work ? 'next-action' : themes.includes('reply') ? 'after-send' : 'intention-before-opening';
  const practice = getPractice(id);
  if (!practice || exclude.has(id)) return null;
  const reason = work
    ? t('You said you were stuck and then drifted. Name one small step before the phone.')
    : themes.includes('reply')
      ? place
        ? t('You said that after replying you drifted to {place}. Try the pause right after you press send.', { place })
        : t('You said that after replying you drifted. Try the pause right after you press send.')
      : t('You said you drifted after closing the app. Try naming the reason before you open it.');
  return { practice, reason, alternatives: alternativesFor(practice, exclude), fromPatternKey: null };
}

function firstPatternChoice(patterns: PatternCard[], exclude: Set<string>): TodayChoice | null {
  for (const card of patterns) {
    const id = experimentFor(card);
    const practice = getPractice(id);
    if (!practice || exclude.has(practice.id)) continue;
    return {
      practice,
      reason: card.reworded ? t('In your words: “{words}”. Try this at the moment it starts.', { words: card.sentence }) : t('You have mentioned “{a}” and “{b}” together in {n} moments. Try this at the moment it usually starts.', {
        a: labelOf(card.context),
        b: labelOf(card.behaviour),
        n: card.matchCount,
      }),
      alternatives: alternativesFor(practice, exclude),
      fromPatternKey: card.key,
    };
  }
  return null;
}

function alternativesFor(current: Practice, exclude: Set<string>): Practice[] {
  return PRACTICES.filter(
    (p) => p.id !== current.id && !exclude.has(p.id) && (p.phase === 'First app' || p.phase === 'Pilot'),
  ).slice(0, 3);
}
