import { LocalCompanion, retrieve } from '../src/domain/companion';
import { LESSONS, isApproved, lessonFor, showDraftLessons, visibleLessons } from '../src/domain/lessons';
import { emptyProfile } from '../src/domain/onboarding';
import { getPractice } from '../src/domain/practices';

afterEach(() => showDraftLessons(false));
const named = LESSONS.filter((l) => l.attribution !== 'Return');

describe('lessons that name a teacher', () => {
  it('carry a source, another view, limits, rights and a real practice', () => {
    for (const l of named) {
      expect(l.sourceUrl).toMatch(/^https:/);
      for (const part of [l.sourceNote, l.contraryView, l.limits, l.rights, l.review?.comparedOn]) expect(part).toBeTruthy();
      expect(l.practiceIds.every((id) => getPractice(id))).toBe(true);
      // No quotation marks: nothing here is presented as someone's exact words.
      expect(l.title + l.body.replace(/“should”/g, '')).not.toMatch(/[“”"]/);
    }
    for (const who of ['Ouspensky', 'Krishnamurti']) expect(named.filter((l) => l.attribution === who).length).toBeGreaterThanOrEqual(6);
  });
  it('never appear anywhere until a person has approved them', () => {
    const waiting = named.filter((l) => !isApproved(l)).map((l) => l.id);
    const shown = visibleLessons().map((l) => l.id);
    expect(shown.some((id) => waiting.includes(id))).toBe(false);
    for (const q of ['krishnamurti on effort and control', 'remember myself', 'concentration and attention']) {
      expect(retrieve(q, 5).lessons.some((l) => waiting.includes(l.id))).toBe(false);
    }
    expect(lessonFor('effort-non-forcing')?.attribution).toBe('Return');
  });
  it('are compared side by side, with no winner', async () => {
    showDraftLessons(true);
    const lessons = [named.find((l) => l.attribution === 'Ouspensky')!, named.find((l) => l.attribution === 'Krishnamurti')!];
    const reply = await new LocalCompanion().reply({ question: 'q', style: 'comparative', profile: emptyProfile(), patterns: [], lessons, practices: [] });
    expect(reply.text).toContain('Ouspensky, paraphrased by Return');
    expect(reply.text).toContain('Krishnamurti, paraphrased by Return');
    expect(reply.text).toContain('They do not agree');
  });
});
