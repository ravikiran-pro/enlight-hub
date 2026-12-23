import { newEntry } from '../src/domain/entry';
import { emptyProfile } from '../src/domain/onboarding';
import { derivePatterns, experimentFor } from '../src/domain/patterns';
import { buildWeeklyReview, compareReviews, noticingWeek, reviewVersion, weekKeyOf } from '../src/domain/review';
import { chooseToday } from '../src/domain/today';
import type { Entry, PatternDecision, ReviewView } from '../src/domain/types';
import * as repo from '../src/data/repo';
import { migratedDb } from './helpers/db';

const NOW = new Date(2026, 11, 23, 20, 0);
const at = (id: string, p: Partial<Entry>) => newEntry({ id, kind: 'incident', createdAt: +NOW - 1000, dayKey: '2026-12-23', ...p });
const es = [at('a', { situation: 'stuck at work', action: 'scrolled' }), at('b', { situation: 'stuck on the report', action: 'opened reels' }), at('c', { situation: 'after dinner', action: 'read a book' })];
const d = (p: Partial<PatternDecision>): PatternDecision => ({ key: 'work->scroll', status: 'suggested', updatedAt: 1, wording: '', exceptionIds: [], firstMoment: null, ...p });
const card = (...ds: PatternDecision[]) => derivePatterns(es, ds).find((p) => p.key === 'work->scroll');

describe('a pattern the person can correct', () => {
  it('uses their words everywhere', () => {
    const words = 'I reach for it when the next step is unclear';
    expect(card(d({ wording: words }))).toMatchObject({ sentence: words, reworded: true });
    const input = { entries: es, decisions: [d({ wording: words })] };
    expect(buildWeeklyReview({ ...input, sessions: [], now: +NOW }).pattern?.sentence).toBe(words);
    expect(chooseToday({ ...input, profile: emptyProfile(), recentPracticeIds: [], now: +NOW }).reason).toContain(words);
  });
  it('counts an exception they add, and drops the pattern when too little is left', () => {
    expect(card(d({ exceptionIds: ['c'] }))).toMatchObject({ matchCount: 2, contextCount: 3, exceptionEntryIds: ['c'] });
    expect(card(d({ exceptionIds: ['a'] }))).toBeUndefined();
  });
  it('moves the practice to where they say it starts', () => {
    expect(experimentFor(card()!)).toBe('next-action');
    expect(experimentFor(card(d({ firstMoment: 'reply' }))!)).toBe('after-send');
    expect(experimentFor(card(d({ firstMoment: 'open' }))!)).toBe('intention-before-opening');
  });
  it('stays rejected when new moments match', () => {
    const more = [...es, at('e', { situation: 'stuck again', action: 'scrolled' })];
    expect(derivePatterns(more, [d({ status: 'rejected' })]).some((p) => p.key === 'work->scroll')).toBe(false);
  });
  it('works with the person’s own themes, in any language', () => {
    const own = ['x', 'y'].map((id) => at(id, { situation: 'அம்மா அழைத்தார்', tags: ['அம்மா'], action: 'scrolled' }));
    expect(derivePatterns(own, []).map((p) => p.key)).toContain('அம்மா->scroll');
  });
  it('stops the guide repeating a pattern that was rejected', async () => {
    const db = await migratedDb();
    await repo.insertMessage(db, { id: 'm', role: 'companion', content: 'You scroll when stuck', createdAt: 1, sourceIds: ['work->scroll'], entryIds: ['a'] });
    await repo.saveDecision(db, d({ status: 'confirmed' }));
    expect((await repo.listMessages(db))[0]!.content).toBe('You scroll when stuck');
    await repo.saveDecision(db, d({ status: 'rejected' }));
    expect((await repo.listMessages(db))[0]!.content).toBe(repo.CORRECTED_REPLY);
    expect(await repo.listDecisions(db)).toEqual([d({ status: 'rejected' })]);
  });
});

describe('a fair comparison of two reviews', () => {
  const v = (weekKey: string, version: ReviewView['version'], changed: ReviewView['changed'] = null): ReviewView => ({ weekKey, version, practiceId: null, changed, createdAt: 1 });
  it('starts at random, takes turns, and does not switch within a week', () => {
    expect(reviewVersion([], 'w', () => 0.1)).toBe('plain');
    expect(reviewVersion([], 'w', () => 0.9)).toBe('pattern');
    expect(reviewVersion([v('2026-12-14', 'plain')], '2026-12-21')).toBe('pattern');
    expect(reviewVersion([v('2026-12-21', 'plain')], '2026-12-21')).toBe('plain');
    expect(weekKeyOf('2026-12-27')).toBe('2026-12-21');
  });
  it('counts only answered weeks', () => {
    expect(compareReviews([v('1', 'plain', 'yes'), v('2', 'pattern', 'no'), v('3', 'plain')])).toEqual({ plain: { changed: 1, answered: 1 }, pattern: { changed: 0, answered: 1 } });
  });
});

describe('when the person noticed', () => {
  it('separates reminders from noticing alone, and shows missing days', () => {
    const cue = { id: 'q', plannedAt: +new Date(2026, 11, 22, 10, 0), dayKey: '2026-12-22', kind: 'cue' as const, practiceId: 'door-anchor', answer: 'noticed' as const, answeredAt: +new Date(2026, 11, 22, 10, 5) };
    const week = noticingWeek({ entries: [at('r', { kind: 'return', prompted: false, createdAt: +new Date(2026, 11, 23, 9, 0) })], cues: [cue], window: { startMinute: 480, lengthMinute: 840 }, now: NOW });
    expect(week).toHaveLength(7);
    expect(week[6]).toMatchObject({ dayKey: '2026-12-23', missing: false, points: [{ minute: 60, prompted: false }] });
    expect(week[5]!.points).toEqual([{ id: 'q', minute: 125, prompted: true }]);
    expect(week[0]!.missing).toBe(true);
  });
});
