import { buildPlan, emptyProfile } from '../src/domain/onboarding';
import { LESSONS, getLesson } from '../src/domain/lessons';
import { PRACTICES, getPractice } from '../src/domain/practices';
import { derivePatterns, deriveTags, MIN_SUPPORT } from '../src/domain/patterns';
import { chooseToday } from '../src/domain/today';
import { buildWeeklyReview } from '../src/domain/review';
import { LocalCompanion, retrieve, explainSources } from '../src/domain/companion';
import { isInQuiet, logicalDayKey, planCues, formatMinute, dateKey } from '../src/domain/time';
import type { Entry, PracticeSession } from '../src/domain/types';

function entry(partial: Partial<Entry> & { id: string; createdAt: number }): Entry {
  return {
    kind: 'incident',
    dayKey: '2026-12-01',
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

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 11, 20, 12, 0, 0);

describe('catalogue integrity', () => {
  it('has unique practice ids and only known phases', () => {
    const ids = PRACTICES.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const p of PRACTICES) {
      expect(['First app', 'Pilot', 'Next test', 'Future', 'Exclude']).toContain(p.phase);
      expect(p.steps.length).toBeGreaterThan(0);
    }
  });

  it('has unique lesson ids and links every lesson to real practices', () => {
    const ids = LESSONS.map((l) => l.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const l of LESSONS) {
      for (const pid of l.practiceIds) expect(getPractice(pid)).toBeDefined();
    }
  });

  it('requires a source link for every attributed lesson', () => {
    for (const l of LESSONS) {
      if (l.attribution !== 'Return') expect(l.sourceUrl).toMatch(/^https:\/\//);
    }
  });

  it('never includes the Exclude-phase practices in the reachable set', () => {
    const excluded = PRACTICES.filter((p) => p.phase === 'Exclude');
    expect(excluded).toHaveLength(0);
  });
});

describe('quiet hours and personal day', () => {
  it('handles quiet periods that cross midnight', () => {
    const quiet = { startMinute: 22 * 60, endMinute: 7 * 60 };
    expect(isInQuiet(23 * 60, quiet)).toBe(true);
    expect(isInQuiet(3 * 60, quiet)).toBe(true);
    expect(isInQuiet(12 * 60, quiet)).toBe(false);
    expect(isInQuiet(7 * 60, quiet)).toBe(false);
  });

  it('keeps a 1am entry with the previous evening when the day starts at 4pm', () => {
    const oneAm = new Date(2026, 11, 21, 1, 0, 0);
    expect(logicalDayKey(oneAm, 16 * 60)).toBe('2026-12-20');
    const fivePm = new Date(2026, 11, 21, 17, 0, 0);
    expect(logicalDayKey(fivePm, 16 * 60)).toBe('2026-12-21');
    expect(dateKey(oneAm)).toBe('2026-12-21');
  });

  it('plans cues inside the window and never inside quiet hours', () => {
    const cues = planCues({
      window: { startMinute: 8 * 60, lengthMinute: 14 * 60 },
      quiet: { startMinute: 13 * 60, endMinute: 14 * 60 },
      frequency: 'often',
      random: () => 0.5,
    });
    expect(cues.length).toBeGreaterThan(0);
    for (const c of cues) {
      expect(c).toBeGreaterThanOrEqual(8 * 60);
      expect(c).toBeLessThan(22 * 60);
      expect(isInQuiet(c, { startMinute: 13 * 60, endMinute: 14 * 60 })).toBe(false);
    }
  });

  it('keeps cues spaced and within the daily cap, even when the window is short', () => {
    const cues = planCues({
      window: { startMinute: 16 * 60, lengthMinute: 11 * 60 },
      quiet: null,
      frequency: 'often',
      minSpacingMin: 90,
      dailyCap: 3,
      random: () => 0.99,
    });
    expect(cues.length).toBeLessThanOrEqual(3);
    // Gaps are measured around the clock, because the window can cross midnight.
    for (let i = 0; i < cues.length; i++) {
      const a = cues[i]!;
      const b = cues[(i + 1) % cues.length]!;
      const gap = (b - a + 24 * 60) % (24 * 60);
      if (cues.length > 1) expect(gap).toBeGreaterThanOrEqual(90);
    }
  });

  it('handles a day that crosses midnight and returns minutes between 0 and 1439', () => {
    const cues = planCues({
      window: { startMinute: 16 * 60, lengthMinute: 11 * 60 },
      quiet: null,
      frequency: 'normal',
      random: () => 0.5,
    });
    for (const c of cues) {
      expect(c).toBeGreaterThanOrEqual(0);
      expect(c).toBeLessThan(24 * 60);
    }
  });

  it('formats minutes for display', () => {
    expect(formatMinute(7 * 60 + 5)).toBe('07:05');
    expect(formatMinute(25 * 60)).toBe('01:00');
  });
});

describe('vocabulary tags', () => {
  it('derives tags from words the person wrote', () => {
    expect(deriveTags('Opened Instagram for 18 minutes')).toEqual(expect.arrayContaining(['scroll']));
    expect(deriveTags('I replied to a friend')).toEqual(expect.arrayContaining(['reply', 'friend']));
  });

  it('does not match inside longer words', () => {
    expect(deriveTags('a sentence about nothing in particular')).not.toContain('phone');
  });
});

describe('patterns', () => {
  const entries: Entry[] = [
    entry({ id: 'a', createdAt: NOW - 3 * DAY, situation: 'Stuck on a task', action: 'Opened Instagram', consequence: 'Lost time' }),
    entry({ id: 'b', createdAt: NOW - 2 * DAY, situation: 'Stuck again at work', action: 'Scrolled reels', consequence: '' }),
    entry({ id: 'c', createdAt: NOW - DAY, situation: 'Stuck', action: 'Wrote the next step and went back to work' }),
  ];

  it('shows a pattern only with enough supporting entries', () => {
    const cards = derivePatterns(entries.slice(0, 1), []);
    expect(cards).toHaveLength(0);
    const cards2 = derivePatterns(entries, []);
    expect(cards2.some((c) => c.context === 'work' && c.behaviour === 'scroll')).toBe(true);
  });

  it('reports exceptions alongside the pattern with denominators', () => {
    const card = derivePatterns(entries, []).find((c) => c.context === 'work' && c.behaviour === 'scroll')!;
    expect(card.matchCount).toBeGreaterThanOrEqual(MIN_SUPPORT);
    expect(card.contextCount).toBe(3);
    expect(card.exceptionEntryIds).toContain('c');
    expect(card.sentence).toContain('observation');
  });

  it('removes a pattern when its supporting entries are deleted', () => {
    const deletedB = entries.map((e) => (e.id === 'b' ? { ...e, deleted: true } : e));
    const card = derivePatterns(deletedB, []).find((c) => c.context === 'work' && c.behaviour === 'scroll');
    expect(card).toBeUndefined();
  });

  it('hides rejected patterns from the map and from advice', () => {
    const cards = derivePatterns(entries, [{ key: 'work->scroll', status: 'rejected', updatedAt: NOW }]);
    expect(cards.find((c) => c.key === 'work->scroll')).toBeUndefined();
  });

  it('keeps a confirmed status on a pattern', () => {
    const cards = derivePatterns(entries, [{ key: 'work->scroll', status: 'confirmed', updatedAt: NOW }]);
    expect(cards.find((c) => c.key === 'work->scroll')?.status).toBe('confirmed');
  });
});

describe('today choice', () => {
  it('uses the starting plan when there is no pattern', () => {
    const profile = { ...emptyProfile(), preferredPracticeIds: ['silent-sitting'] };
    const choice = chooseToday({ profile, entries: [], decisions: [], recentPracticeIds: [] });
    expect(choice.practice.id).toBe('silent-sitting');
    expect(choice.fromPatternKey).toBeNull();
  });

  it('prefers a pattern and explains the reason from the person’s own words', () => {
    const entries = [
      entry({ id: 'a', createdAt: NOW - 3 * DAY, situation: 'Stuck on a task', action: 'Opened Instagram' }),
      entry({ id: 'b', createdAt: NOW - 2 * DAY, situation: 'Stuck again', action: 'Scrolled reels' }),
    ];
    const choice = chooseToday({ profile: emptyProfile(), entries, decisions: [], recentPracticeIds: [] });
    expect(choice.fromPatternKey).not.toBeNull();
    expect(choice.reason).toContain('work');
  });

  it('avoids recently repeated practices', () => {
    const profile = { ...emptyProfile(), preferredPracticeIds: ['silent-sitting', 'boredom'] };
    const choice = chooseToday({ profile, entries: [], decisions: [], recentPracticeIds: ['silent-sitting'] });
    expect(choice.practice.id).toBe('boredom');
  });
});

describe('weekly review', () => {
  it('invites a second observation instead of claiming a trend', () => {
    const review = buildWeeklyReview({
      entries: [entry({ id: 'a', createdAt: NOW - DAY, situation: 'stuck', action: 'Opened Instagram' })],
      sessions: [],
      decisions: [],
      now: NOW,
    });
    expect(review.pattern).toBeNull();
    expect(review.note).toContain('second');
  });

  it('counts recorded entries and completed practice, ignoring stopped sessions', () => {
    const sessions: PracticeSession[] = [
      { id: 's1', practiceId: 'silent-sitting', startedAt: NOW - DAY, endedAt: NOW - DAY + 300_000, plannedSec: 300, actualSec: 300, status: 'completed', note: '', star: true, urgeBefore: null, urgeAfter: null },
      { id: 's2', practiceId: 'silent-sitting', startedAt: NOW - DAY, endedAt: NOW - DAY + 70_000, plannedSec: 300, actualSec: 70, status: 'stopped_early', note: '', star: false, urgeBefore: null, urgeAfter: null },
    ];
    const review = buildWeeklyReview({ entries: [], sessions, decisions: [], now: NOW });
    expect(review.completedCount).toBe(1);
  });
});

describe('companion', () => {
  it('retrieves lessons relevant to the question', () => {
    const { lessons } = retrieve('I keep opening my phone and scrolling');
    expect(lessons.map((l) => l.id)).toEqual(expect.arrayContaining(['return-urges-change']));
  });

  it('answers from approved sources and labels attributed paraphrases', async () => {
    const q = 'How do I remember myself during ordinary work?';
    const { lessons, practices } = retrieve(q);
    expect(lessons[0]?.id).toBe('return-deliberate-remembering');
    const reply = await new LocalCompanion().reply({
      question: q,
      style: 'gentle',
      profile: emptyProfile(),
      patterns: [],
      lessons,
      practices,
    });
    expect(reply.provider).toBe('local');
    expect(reply.sourceIds).toContain('return-deliberate-remembering');
    expect(reply.text).toContain('paraphrased by Return');
    expect(reply.text).toContain('Ouspensky');
  });

  it('never presents a pattern as a cause', async () => {
    const patterns = derivePatterns(
      [
        entry({ id: 'a', createdAt: NOW - 3 * DAY, situation: 'Stuck on a task', action: 'Opened Instagram' }),
        entry({ id: 'b', createdAt: NOW - 2 * DAY, situation: 'Stuck again', action: 'Scrolled reels' }),
      ],
      [],
    );
    const reply = await new LocalCompanion().reply({
      question: 'why do I scroll when stuck',
      style: 'direct',
      profile: emptyProfile(),
      patterns,
      lessons: retrieve('why do I scroll when stuck').lessons,
      practices: retrieve('why do I scroll when stuck').practices,
    });
    expect(reply.text).toContain('observation, not a cause');
    expect(reply.sourceIds).toContain(patterns[0]!.key);
  });

  it('never returns a reply with no sources', async () => {
    const reply = await new LocalCompanion().reply({
      question: 'zzzz',
      style: 'quiet',
      profile: emptyProfile(),
      patterns: [],
      lessons: [],
      practices: [],
    });
    expect(reply.sourceIds.length).toBeGreaterThan(0);
  });

  it('explains each source, including the attribution', () => {
    const detail = explainSources(['return-deliberate-remembering'], []);
    expect(detail[0]!.detail).toContain('Ouspensky');
    expect(getLesson('return-deliberate-remembering')?.sourceUrl).toBeDefined();
  });
});

describe('onboarding plan', () => {
  it('always starts with the interactive first practice and reflects the reason', () => {
    const plan = buildPlan({ ...emptyProfile(), reason: 'habit' });
    expect(plan.practiceIds[0]).toBe('first-reading');
    expect(plan.practiceIds).toContain('after-send');
  });

  it('uses the person’s own words for the focus when given', () => {
    const plan = buildPlan({ ...emptyProfile(), reasonOwnText: 'Finish a reply without losing 20 minutes' });
    expect(plan.focusText).toBe('Finish a reply without losing 20 minutes');
  });
});
