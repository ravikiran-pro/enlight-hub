import * as Notifications from 'expo-notifications';
import { DEFAULT_REMINDERS, listCueEvents } from '../src/data/repo';
import { rescheduleCues, scheduleEnd } from '../src/services/notifications';
import { migratedDb } from './helpers/db';

jest.mock('react-native', () => ({ Platform: { OS: 'android' } }));
jest.mock('expo-notifications', () => ({
  AndroidImportance: { DEFAULT: 3, HIGH: 4 },
  SchedulableTriggerInputTypes: { DATE: 'date' },
  setNotificationHandler: jest.fn(),
  getPermissionsAsync: jest.fn(async () => ({ granted: true })),
  setNotificationChannelAsync: jest.fn(async () => null),
  setNotificationCategoryAsync: jest.fn(async () => null),
  getAllScheduledNotificationsAsync: jest.fn(async () => []),
  scheduleNotificationAsync: jest.fn(async () => 'id'),
}));
const mocked = jest.mocked(Notifications);
const triggers = () => mocked.scheduleNotificationAsync.mock.calls.map((c) => c[0].trigger as { channelId?: string });
beforeEach(() => mocked.scheduleNotificationAsync.mockClear());

it('schedules a week of reminders on its own channel', async () => {
  const db = await migratedDb();
  const plan = await rescheduleCues(db, DEFAULT_REMINDERS);
  expect(plan.length).toBeGreaterThan(5);
  expect(triggers()).toHaveLength(plan.length);
  expect(triggers().every((x) => x.channelId === 'cues-bell-vibrate')).toBe(true);
  expect(await listCueEvents(db)).toHaveLength(plan.length);
});

it('still schedules them when the phone cannot make a channel', async () => {
  mocked.setNotificationChannelAsync.mockRejectedValue(new Error('NullPointerException'));
  const plan = await rescheduleCues(await migratedDb(), DEFAULT_REMINDERS);
  expect(plan.length).toBeGreaterThan(5);
  expect(triggers().every((x) => x.channelId === undefined)).toBe(true);
  await scheduleEnd('a', 'Sit', 60);
  expect(triggers()).toHaveLength(plan.length + 1);
});

it('rings with a bell unless the person wants it quiet', async () => {
  mocked.setNotificationChannelAsync.mockReset().mockResolvedValue(null);
  await rescheduleCues(await migratedDb(), DEFAULT_REMINDERS);
  expect(mocked.setNotificationChannelAsync).toHaveBeenCalledWith('cues-bell-vibrate', expect.objectContaining({ sound: 'bell.wav' }));
  mocked.scheduleNotificationAsync.mockClear();
  await rescheduleCues(await migratedDb(), { ...DEFAULT_REMINDERS, chime: false, vibrate: false });
  expect(mocked.setNotificationChannelAsync).toHaveBeenLastCalledWith('cues', expect.objectContaining({ sound: null, enableVibrate: false }));
  expect(mocked.scheduleNotificationAsync.mock.calls.every((c) => c[0].content.sound === false)).toBe(true);
});
