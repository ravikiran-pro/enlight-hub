import * as Notifications from 'expo-notifications';
import type { SQLiteDatabase } from 'expo-sqlite';
import { Platform } from 'react-native';
import { answerCue, replaceUpcomingCues } from '../data/repo';
import { planSchedule, snoozeUntil, type PlannedCue } from '../domain/cues';
import type { ReminderSettings } from '../domain/types';
import { t } from '../i18n';
import { noteError } from './last-error';

/**
 * Local awareness cues. Each cue is a complete, small exercise shown in the
 * notification itself, with “Noticed” and “Later” on it, so the person can answer
 * without opening the app. Nothing is sent from a server.
 */

/** In our own build this is the bell from assets. Expo Go does not have it and uses the phone's sound. */
const BELL = 'bell.wav';
const channelFor = (s: Pick<ReminderSettings, 'vibrate' | 'chime'>) => `cues${s.chime ? '-bell' : ''}${s.vibrate ? '-vibrate' : ''}`;
export const CUE_CATEGORY = 'awareness-cue';
export const CUE_TASK = 'return-cue-answers';

export type PermissionState = 'granted' | 'denied' | 'undetermined';
export type CueData = { cueId?: string; route?: string; practiceId?: string; title?: string; body?: string };

if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
  });
}

export async function getPermission(): Promise<PermissionState> {
  if (Platform.OS === 'web') return 'denied';
  try {
    const p = await Notifications.getPermissionsAsync();
    if (p.granted) return 'granted';
    return p.canAskAgain === false ? 'denied' : 'undetermined';
  } catch {
    return 'denied';
  }
}

export async function requestPermission(): Promise<PermissionState> {
  try {
    const p = await Notifications.requestPermissionsAsync();
    return p.granted ? 'granted' : 'denied';
  } catch {
    return 'denied';
  }
}

/** Channels that exist on this phone. Some versions of Expo Go fail to make one. */
const made = new Set<string>();

/** Make a channel, or carry on without: Android then uses its own default one. */
async function channel(id: string, options: Parameters<typeof Notifications.setNotificationChannelAsync>[1]): Promise<void> {
  try {
    await Notifications.setNotificationChannelAsync(id, options);
    made.add(id);
  } catch (e) {
    noteError(e, 'notification channel');
    made.delete(id);
  }
}
const onChannel = (id: string): { channelId?: string } => (made.has(id) ? { channelId: id } : {});

async function prepare(settings: ReminderSettings): Promise<void> {
  if (Platform.OS === 'android') {
    // Android fixes a channel's sound and vibration when it is created, so there is one for each choice.
    await channel(channelFor(settings), {
      name: t(settings.vibrate ? 'Awareness cues' : 'Awareness cues without vibration'),
      importance: Notifications.AndroidImportance.DEFAULT,
      sound: settings.chime ? BELL : null,
      ...(settings.vibrate ? { vibrationPattern: [0, 200] } : { enableVibrate: false }),
    });
  }
  // Android answers in the background through the task in cue-task.ts. iOS only hears the
  // buttons of a closed app if they open it.
  const options = { opensAppToForeground: Platform.OS === 'ios' };
  await Notifications.setNotificationCategoryAsync(CUE_CATEGORY, [
    { identifier: 'noticed', buttonTitle: t('Noticed'), options },
    { identifier: 'later', buttonTitle: t('Later'), options },
  ]);
}

async function schedule(id: string, at: Date, cue: { title: string; body: string }, data: CueData, settings: ReminderSettings, buttons: boolean): Promise<void> {
  await Notifications.scheduleNotificationAsync({
    identifier: id,
    content: {
      title: settings.discreetPreviews ? 'Return' : t(cue.title),
      body: settings.discreetPreviews ? t('A short moment is ready.') : t(cue.body),
      data: { ...data, title: cue.title, body: cue.body },
      sound: settings.chime ? BELL : false,
      ...(buttons ? { categoryIdentifier: CUE_CATEGORY } : {}),
    },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at, ...onChannel(channelFor(settings)) },
  });
}

let queue: Promise<unknown> = Promise.resolve();

/** Replace every scheduled cue with a fresh week. Calls run one after another, never at once. */
export function rescheduleCues(db: SQLiteDatabase, settings: ReminderSettings, dailyLimit?: number): Promise<PlannedCue[]> {
  const run = queue.then(() => reschedule(db, settings, dailyLimit)).catch((e: unknown) => {
    noteError(e, 'reminders');
    return [];
  });
  queue = run;
  return run;
}

async function reschedule(db: SQLiteDatabase, settings: ReminderSettings, dailyLimit?: number): Promise<PlannedCue[]> {
  const now = new Date();
  if (settings.pauseAll || !settings.enabled) await cancelCues();
  else await cancelOwn();
  const allowed = (await getPermission()) === 'granted';
  const plan = allowed ? planSchedule(settings, now, { dailyLimit }) : [];
  if (plan.length > 0) await prepare(settings);
  for (const cue of plan) {
    const data: CueData = { cueId: cue.id, practiceId: cue.kind === 'cue' ? cue.practiceId : undefined, route: cue.kind === 'evening' ? '/today' : '/pause' };
    await schedule(cue.id, cue.at, cue, data, settings, cue.kind === 'cue');
  }
  await replaceUpcomingCues(db, plan.map((c) => ({ id: c.id, plannedAt: c.at.getTime(), dayKey: c.dayKey, kind: c.kind, practiceId: c.practiceId, answer: null, answeredAt: null })), now.getTime());
  return plan;
}

/** Cancels cues and evening questions. A sit that is running keeps its own end notification. */
async function cancelOwn(): Promise<void> {
  const all = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(all.filter((n) => /^(cue|evening)-/.test(n.identifier)).map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)));
}

export async function cancelCues(): Promise<void> {
  if (Platform.OS === 'web') return;
  await Notifications.cancelAllScheduledNotificationsAsync().catch(() => undefined);
}

/** A cue in a few seconds, so the person can see how it looks on their lock screen. */
export async function sendTestCue(settings: ReminderSettings, seconds = 5): Promise<boolean> {
  try {
    await prepare(settings);
    await schedule('test-cue', new Date(Date.now() + seconds * 1000), { title: 'A moment to notice', body: 'Feel your feet as you continue what you’re doing.' }, { route: '/pause' }, settings, true);
    return true;
  } catch (e) {
    noteError(e, 'test cue');
    return false;
  }
}

/** Record an answer. “Later” brings the same cue back once. Safe to run twice for one tap. */
export async function handleCueAnswer(db: SQLiteDatabase, settings: ReminderSettings, action: string, data: CueData): Promise<void> {
  const { cueId } = data;
  if (action === 'noticed' || action === 'later') await Notifications.dismissNotificationAsync(cueId ?? 'test-cue').catch(() => undefined);
  if (!cueId) return;
  if (action === 'noticed') return answerCue(db, cueId, 'noticed');
  if (action === 'later') {
    await answerCue(db, cueId, 'later');
    const at = snoozeUntil(new Date(), settings);
    // The second time there is no “Later”, so one cue can never turn into a chain.
    if (at && data.title && data.body) await schedule(`later-${cueId}`, at, { title: data.title, body: data.body }, data, settings, false);
    return;
  }
  return answerCue(db, cueId, 'opened');
}

/* ---------- the end of a practice, for when the screen is locked ---------- */

const endChannel = (bell: boolean) => (bell ? 'practice-end-bell' : 'practice-end');

/** One second late on purpose, so an open app can ring by itself and cancel this. Tells the person a practice is over, even with the screen locked. Quietly does nothing without permission. */
export async function scheduleEnd(id: string, title: string, seconds: number, { route = '/pause', bell = false }: { route?: string; bell?: boolean } = {}): Promise<void> {
  if (Platform.OS === 'web' || seconds < 5) return;
  try {
    if ((await getPermission()) !== 'granted') return;
    if (Platform.OS === 'android') {
      await channel(endChannel(bell), { name: t('End of a practice'), importance: Notifications.AndroidImportance.HIGH, sound: bell ? BELL : null, vibrationPattern: [0, 500, 250, 500] });
    }
    await Notifications.scheduleNotificationAsync({
      identifier: `sit-${id}`,
      content: { title: t('Time is up'), body: t(title), data: { route }, sound: bell ? BELL : false },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(Date.now() + seconds * 1000 + 1000), ...onChannel(endChannel(bell)) },
    });
  } catch (e) {
    noteError(e, 'end of practice'); // The timer on screen still works.
  }
}

export async function cancelEnd(id: string): Promise<void> {
  if (Platform.OS === 'web') return;
  await Notifications.cancelScheduledNotificationAsync(`sit-${id}`).catch(() => undefined);
  await Notifications.dismissNotificationAsync(`sit-${id}`).catch(() => undefined);
}
