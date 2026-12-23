import { loadChecks, saveChecks } from '../src/data/repo';
import { exportAll } from '../src/data/backup';
import { CHECKS, checkReport } from '../src/domain/phone-check';
import { migratedDb } from './helpers/db';

it('writes one report with every answer, what is open, and the errors', () => {
  const text = checkReport({ bell: { ok: false, note: ' nothing ' }, vibrate: { ok: true, note: '' } }, ['1.0.0'], ['bell: Error: no file']);
  expect(text).toContain('FAIL Bell: nothing');
  expect(text).toContain('OK   Vibration');
  expect(text).toContain('-    Rain');
  expect(text).toContain('bell: Error: no file');
  expect(new Set(CHECKS.map((c) => c.id)).size).toBe(CHECKS.length);
});

it('keeps answers after the app is closed, on this phone only', async () => {
  const db = await migratedDb();
  await saveChecks(db, { bell: { ok: false, note: 'only-here' } });
  expect(await loadChecks(db)).toEqual({ bell: { ok: false, note: 'only-here' } });
  expect(await exportAll(db)).not.toContain('only-here');
});
