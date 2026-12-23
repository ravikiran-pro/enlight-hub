import { newEntry, movePart, orderedParts } from '../src/domain/entry';
import { answerFollowUp, eveningQuestion, nextQuestion } from '../src/domain/followup';
import { emptyProfile } from '../src/domain/onboarding';
import { derivePatterns, themesOf } from '../src/domain/patterns';
import { chooseToday } from '../src/domain/today';
import { isEvening } from '../src/domain/time';
import type { Entry } from '../src/domain/types';
import { MIGRATIONS, migrate } from '../src/data/db';
import * as repo from '../src/data/repo';
import { migratedDb, openTestDb } from './helpers/db';

const NOW = Date.UTC(2026, 11, 20, 12);
const at = (p: Partial<Entry>) => newEntry({ id: 'x', kind: 'incident', createdAt: NOW, dayKey: '2026-12-20', ...p });

describe('one follow-up, shaped by the moment', () => {
  it('asks where the time went after a phone moment', () => {
    const e = at({ situation: 'replied to a friend', action: 'opened reels' });
    expect(nextQuestion(e)?.field).toBe('nextStep');
    expect(nextQuestion(answerFollowUp(e, 'nextStep', 'drifted'))?.field).toBe('nextPlace');
  });
  it('treats a chosen break as planned and stops asking', () => {
    const e = answerFollowUp(at({ action: 'opened reels' }), 'nextStep', 'break');
    expect(e.planned).toBe(true);
    expect(nextQuestion(e)).toBeNull();
  });
  it('asks when the reply formed after an interruption, and a next step when stuck', () => {
    expect(nextQuestion(at({ action: 'I interrupted her' }))?.question).toMatch(/reply start to form/);
    expect(nextQuestion(at({ situation: 'stuck on the report' }))?.field).toBe('intention');
  });
  it('never asks about a typed screen-time total', () => {
    expect(nextQuestion(at({ kind: 'screen_time', situation: 'Time on Instagram' }))).toBeNull();
  });
});

describe('the evening question', () => {
  it('uses the first moment of the day that has something open, or asks if it came up', () => {
    const first = at({ id: 'a', createdAt: NOW - 5000, action: 'scrolled' });
    const second = at({ id: 'b', action: 'scrolled' });
    expect(eveningQuestion([second, first], '2026-12-20')).toMatchObject({ entry: { id: 'a' } });
    expect(eveningQuestion([], '2026-12-20')).toBe('came-up');
    expect(eveningQuestion([at({ planned: true, action: 'scrolled' })], '2026-12-20')).toBeNull();
  });
  it('knows the evening of a day that runs from 4 pm to 3 am', () => {
    const w = { startMinute: 16 * 60, lengthMinute: 11 * 60 };
    expect(isEvening(new Date(2026, 11, 21, 1, 0), w)).toBe(true);
    expect(isEvening(new Date(2026, 11, 20, 18, 0), w)).toBe(false);
    expect(isEvening(new Date(2026, 11, 21, 9, 0), w)).toBe(false);
  });
});

describe('answers change tomorrow', () => {
  const today = (e: Entry) => chooseToday({ profile: emptyProfile(), entries: [e], decisions: [], recentPracticeIds: [], now: NOW + 1000 });
  it('moves the practice to where the person drifted, and says why', () => {
    const c = today(at({ situation: 'replied to her', nextStep: 'drifted', nextPlace: 'YouTube' }));
    expect(c.practice.id).toBe('after-send');
    expect(c.reason).toContain('YouTube');
    expect(today(at({ situation: 'stuck at work', nextStep: 'drifted' })).practice.id).toBe('next-action');
  });
  it('changes nothing for a chosen break', () => {
    expect(today(at({ situation: 'replied', nextStep: 'break', planned: true })).practice.id).toBe('first-reading');
  });
});

describe('changing a moment', () => {
  it('keeps the person’s order and themes', () => {
    const e = at({ situation: 'stuck at work', action: 'scrolled' });
    expect(orderedParts({ partOrder: movePart(e, 'action', -1) }).indexOf('action')).toBe(3);
    expect(themesOf({ ...e, tags: ['mother'], mutedTags: ['work'] })).toEqual(['mother', 'scroll']);
  });
  it('updates the map and clears replies that used the old words', async () => {
    const db = await migratedDb();
    const a = at({ id: 'a', situation: 'stuck at work', action: 'scrolled' });
    await repo.insertEntry(db, a);
    await repo.insertEntry(db, at({ id: 'b', situation: 'stuck at work', action: 'scrolled' }));
    await repo.insertMessage(db, { id: 'c', role: 'companion', content: 'old', createdAt: 1, sourceIds: ['work->scroll'], entryIds: ['a'] });
    expect(derivePatterns(await repo.listEntries(db), [])).toHaveLength(1);
    await repo.updateEntry(db, { ...a, action: 'wrote one line', nextStep: 'returned', partOrder: ['action'] }, 99);
    const saved = (await repo.listEntries(db)).find((e) => e.id === 'a')!;
    expect(saved).toMatchObject({ action: 'wrote one line', nextStep: 'returned', partOrder: ['action'], editedAt: 99 });
    expect(derivePatterns(await repo.listEntries(db), [])).toEqual([]);
    expect((await repo.listMessages(db))[0]!.content).toBe(repo.EDITED_REPLY);
  });
  it('moves the old “noticed before the action” text into its own field', async () => {
    const db = openTestDb();
    for (const m of MIGRATIONS.slice(0, 2)) await db.execAsync(m.up);
    await db.execAsync('PRAGMA user_version = 2');
    await db.runAsync("INSERT INTO entries (id, kind, created_at, day_key, situation) VALUES ('r', 'return', 1, 'd', 'Noticed before the action')", []);
    await migrate(db);
    expect((await repo.listEntries(db))[0]).toMatchObject({ situation: '', noticedWhen: 'before', nextStep: null, prompted: null });
  });
  it('saves one answer a day', async () => {
    const db = await migratedDb();
    const d = { dayKey: 'k', cameUp: 'no' as const, intended: '', did: '', noticedWhen: null, prompted: null, followedIntention: null, changedOnPurpose: null, burden: null, trialId: null, trialDay: null, createdAt: 1 };
    await repo.saveDayCheck(db, d);
    await repo.saveDayCheck(db, { ...d, cameUp: 'unsure', followedIntention: false });
    expect(await repo.listDayChecks(db)).toEqual([{ ...d, cameUp: 'unsure', followedIntention: false }]);
  });
});
