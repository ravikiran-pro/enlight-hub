import { getPractice, PRACTICES } from './practices';
import { derivePatterns, experimentFor, labelOf, type PatternCard } from './patterns';
import type { Entry, PatternDecision, Practice, Profile } from './types';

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
 * 1. A pattern the person has not rejected, if it points to a practice.
 * 2. A practice from their starting plan that they have not done recently.
 * 3. A neutral attention practice.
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
}): TodayChoice {
  const { profile, entries, decisions, recentPracticeIds, skippedPracticeId } = input;
  const exclude = new Set([...recentPracticeIds, ...(skippedPracticeId ? [skippedPracticeId] : [])]);
  const patterns = derivePatterns(entries, decisions);

  const patternChoice = firstPatternChoice(patterns, exclude);
  if (patternChoice) return patternChoice;

  const planPractice = profile.preferredPracticeIds
    .map((id) => getPractice(id))
    .find((p): p is Practice => !!p && !exclude.has(p.id));
  if (planPractice) {
    return {
      practice: planPractice,
      reason: 'From the plan you confirmed at the start.',
      alternatives: alternativesFor(planPractice, exclude),
      fromPatternKey: null,
    };
  }

  const fallback = PRACTICES.find((p) => p.id === 'first-reading' && !exclude.has(p.id))
    ?? PRACTICES.find((p) => p.phase === 'First app' && !exclude.has(p.id))
    ?? PRACTICES[0]!;
  return {
    practice: fallback,
    reason: 'A simple attention exercise you can try anywhere.',
    alternatives: alternativesFor(fallback, exclude),
    fromPatternKey: null,
  };
}

function firstPatternChoice(patterns: PatternCard[], exclude: Set<string>): TodayChoice | null {
  for (const card of patterns) {
    const id = experimentFor(card);
    const practice = getPractice(id);
    if (!practice || exclude.has(practice.id)) continue;
    return {
      practice,
      reason: `You have mentioned “${labelOf(card.context)}” and “${labelOf(card.behaviour)}” together in ${card.matchCount} entries. Try this at the moment it usually starts.`,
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
