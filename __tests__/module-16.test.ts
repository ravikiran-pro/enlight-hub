import { execFileSync } from 'node:child_process';
import { exportAll, readBackup, restore } from '../src/data/backup';
import * as repo from '../src/data/repo';
import { retrieve } from '../src/domain/companion';
import { newEntry } from '../src/domain/entry';
import { LESSONS } from '../src/domain/lessons';
import { deriveTags, derivePatterns } from '../src/domain/patterns';
import { setLanguage, t } from '../src/i18n';
import { TA } from '../src/i18n/ta';
import { migratedDb } from './helpers/db';

afterEach(() => setLanguage('en'));

describe('Tamil', () => {
  it('has a translation for every sentence the app can show', () => {
    const missing = execFileSync('node', ['--no-warnings', 'scripts/strings.mjs', '--missing'], { encoding: 'utf8' }).trim().split('\n').map((l) => l.split('\t')[1] ?? '');
    // These are names, codes or ids, the same in every language.
    const same = new Set(['', 'X', 'Return', 'scrollStart', 'lastTime', 'firstPractice', 'helpStyle']);
    expect(missing.filter((m) => !same.has(m))).toEqual([]);
  });
  it('covers Return’s own lessons', () => {
    for (const l of LESSONS.filter((l) => l.attribution === 'Return')) for (const s of [l.title, l.body, l.contraryView]) if (s) expect(TA[s]).toBeTruthy();
  });
  it('keeps every placeholder', () => {
    const vars = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();
    for (const [en, ta] of Object.entries(TA)) expect([en, vars(ta)]).toEqual([en, vars(en)]);
  });
  it('fills in words and falls back to English', () => {
    setLanguage('ta');
    expect(t('About {n} min', { n: 3 })).toBe('சுமார் 3 நிமிடம்');
    expect(t('Not a sentence in the app')).toBe('Not a sentence in the app');
  });
  it('finds themes and patterns in Tamil writing', () => {
    expect(deriveTags('வேலையில் சிக்கிக்கொண்டேன்')).toContain('work');
    expect(deriveTags('ஃபோனை எடுத்து ரீல்ஸ் பார்த்தேன்')).toEqual(expect.arrayContaining(['phone', 'scroll']));
    // “like” and “instead” only look like “phone” and “reply”.
    expect(deriveTags('அது போன்ற ஒன்று')).toEqual([]);
    expect(deriveTags('அதற்குப் பதிலாக')).toEqual([]);
    const es = ['a', 'b'].map((id) => newEntry({ id, kind: 'incident', createdAt: 1, dayKey: 'd', situation: 'வேலையில் சிக்கினேன்', action: 'ரீல்ஸ் பார்த்தேன்' }));
    expect(derivePatterns(es, []).map((p) => p.key)).toContain('work->scroll');
  });
  it('finds practices for a question in Tamil', () => {
    expect(retrieve('பதில் அனுப்பிய பிறகு ஏன் ரீல்ஸ் பார்க்கிறேன்?').practices.map((p) => p.id)).toContain('after-send');
  });
});

describe('voice notes', () => {
  const note = { id: 'v', entryId: 'e', file: 'v.m4a', seconds: 4, createdAt: 1 };
  it('go when their moment goes', async () => {
    const db = await migratedDb();
    await repo.insertEntry(db, newEntry({ id: 'e', kind: 'incident', createdAt: 1, dayKey: 'd' }));
    await repo.saveVoice(db, note);
    expect(await repo.listVoices(db)).toEqual([note]);
    await repo.deleteEntry(db, 'e');
    expect(await repo.listVoices(db)).toEqual([]);
  });
  it('are not part of an export, and a restore does not point at missing files', async () => {
    const db = await migratedDb();
    await repo.saveVoice(db, note);
    const r = readBackup(await exportAll(db));
    if (!r.ok) throw new Error(r.reason);
    expect(r.backup.tables.voice_notes).toEqual([]);
    await restore(db, r.backup);
    expect(await repo.listVoices(db)).toEqual([]);
  });
});
