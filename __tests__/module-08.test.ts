import * as repo from '../src/data/repo';
import { migratedDb } from './helpers/db';
import { DETAIL, REASON_OPTIONS, SCROLL_START, avoidedPractices, buildPlan, emptyProfile, stepAfter, stepBefore, stepsFor } from '../src/domain/onboarding';
import { chooseToday } from '../src/domain/today';
import { getPractice } from '../src/domain/practices';
import type { Profile } from '../src/domain/types';

const p = (x: Partial<Profile>): Profile => ({ ...emptyProfile(), ...x });
const first = (x: Partial<Profile>) => buildPlan(p(x)).practiceIds[0];

describe('branching introduction', () => {
  it('asks only questions that belong to the answer', () => {
    expect(stepsFor(p({ reason: 'habit', detail: 'scroll' }))).toContain('scrollStart');
    expect(stepsFor(p({ reason: 'habit', detail: 'avoid' }))).not.toContain('scrollStart');
    expect(stepsFor(p({ reason: 'curiosity' }))).not.toContain('lastTime');
    expect(stepAfter(p({ reason: 'relationship' }), 'reason')).toBe('detail');
    expect(stepAfter(p({ reason: 'suffering' }), 'reason')).toBe('lastTime');
  });
  it('goes forward and back through every path without getting stuck', () => {
    for (const r of REASON_OPTIONS) for (const d of [null, ...(DETAIL[r.id]?.options.map((o) => o.id) ?? [])]) {
      const who = p({ reason: r.id, detail: d });
      let at = stepsFor(who)[0]!;
      for (let i = 0; i < 14; i++) {
        const next = stepAfter(who, at);
        if (next !== at && at !== 'journey') expect(stepBefore(who, next)).toBe(at);
        at = next;
      }
      expect(at).toBe('plan');
    }
  });
  it('gives different answers different beginnings', () => {
    expect(first({ reason: 'relationship', detail: 'interrupt' })).toBe('urge-to-interrupt');
    expect(first({ reason: 'habit', detail: 'scroll', scrollStart: 'before' })).toBe('intention-before-opening');
    expect(first({ reason: 'habit', detail: 'scroll', scrollStart: 'after' })).toBe('after-send');
    expect(first({ reason: 'habit', detail: 'unknown' })).toBe('sound-silence');
    const focus = SCROLL_START.map((s) => buildPlan(p({ reason: 'habit', detail: 'scroll', scrollStart: s.id })).focusText);
    expect(new Set(focus).size).toBe(4);
  });
  it('only offers practices that exist', () => {
    for (const r of REASON_OPTIONS) for (const d of DETAIL[r.id]?.options ?? [{ id: 'x' }]) for (const s of SCROLL_START) {
      for (const id of buildPlan(p({ reason: r.id, detail: d.id, scrollStart: s.id, feelings: ['Restless', 'Tense'] })).practiceIds) expect(getPractice(id)).toBeDefined();
    }
  });
  it('does not offer again what made things harder', () => {
    const who = p({ reason: 'meditation', detail: 'leave', madeHarder: ['Meditation'] });
    expect(avoidedPractices(who)).toContain('silent-sitting');
    expect(buildPlan(who).practiceIds).not.toContain('silent-sitting');
    for (let i = 0; i < 20; i++) {
      const today = chooseToday({ profile: { ...who, preferredPracticeIds: ['silent-sitting', 'body-scan'] }, entries: [], decisions: [], recentPracticeIds: [], now: i * 86_400_000 });
      expect(avoidedPractices(who)).not.toContain(today.practice.id);
    }
  });
  it('returns to the question where it was interrupted', async () => {
    const db = await migratedDb();
    await repo.saveProfile(db, p({ reason: 'habit', detail: 'scroll', lastTimeDid: 'opened reels', onboardingAt: 'feelings' }));
    expect(await repo.loadProfile(db)).toMatchObject({ onboardedAt: null, onboardingAt: 'feelings', lastTimeDid: 'opened reels' });
  });
});
