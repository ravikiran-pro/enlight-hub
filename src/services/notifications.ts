import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { planCues } from '../domain/time';
import { getPractice } from '../domain/practices';
import type { ReminderSettings } from '../domain/types';

/**
 * Local awareness cues. Each cue is a complete, small exercise shown in the
 * notification itself, so the person can respond without unlocking the phone.
 * Notifications are scheduled for the next two personal days and cancelled and
 * rebuilt whenever the settings change. Nothing is sent from a server.
 */

const CHANNEL = 'awareness-cues';
const HORIZON_DAYS = 2;
const MAX_SCHEDULED = 14;

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

export type PermissionState = 'granted' | 'denied' | 'undetermined';

export async function getPermission(): Promise<PermissionState> {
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

async function ensureChannel(vibrate: boolean): Promise<void> {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(CHANNEL, {
    name: 'Awareness cues',
    importance: Notifications.AndroidImportance.DEFAULT,
    vibrationPattern: vibrate ? [0, 200] : [0],
  });
}

/** Short exercises that fit inside a notification. */
const CUE_TEXT: Array<{ title: string; body: string; practiceId: string }> = [
  { title: 'A moment to notice', body: 'Feel your feet as you continue. Tap “noticed” or dismiss.', practiceId: 'door-anchor' },
  { title: 'Before you reply', body: 'Take one slow breath. Then decide what you want to do.', practiceId: 'impulse-pause' },
  { title: 'Still here?', body: 'Notice where your attention is right now, without changing it.', practiceId: 'thought-observation' },
  { title: 'Return', body: 'Look up. Name one thing you can see, then go back to what you were doing.', practiceId: 'door-anchor' },
];

/** Replace every scheduled cue with a fresh plan. Safe to call repeatedly. */
export async function rescheduleCues(settings: ReminderSettings, now = new Date()): Promise<number> {
  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
  } catch {
    return 0;
  }
  if (!settings.enabled || settings.pauseAll) return 0;

  const perm = await getPermission();
  if (perm !== 'granted') return 0;

  await ensureChannel(settings.vibrate);

  let scheduled = 0;
  for (let offset = 0; offset < HORIZON_DAYS && scheduled < MAX_SCHEDULED; offset++) {
    const dayBase = new Date(now);
    dayBase.setDate(dayBase.getDate() + offset);
    dayBase.setHours(0, 0, 0, 0);

    const minutes = planCues({
      window: settings.window,
      quiet: settings.quiet,
      frequency: settings.frequency,
      minSpacingMin: 75,
      dailyCap: 6,
    });

    for (const minute of minutes) {
      if (scheduled >= MAX_SCHEDULED) break;
      // Personal days can cross midnight: cue minutes past the day boundary fall on the next calendar day.
      const at = new Date(dayBase);
      const crosses = minute < settings.window.startMinute && settings.window.startMinute + settings.window.lengthMinute > 24 * 60;
      if (crosses) at.setDate(at.getDate() + 1);
      at.setHours(Math.floor(minute / 60), minute % 60, 0, 0);
      if (at.getTime() <= now.getTime()) continue;

      const cue = CUE_TEXT[(scheduled + offset) % CUE_TEXT.length]!;
      const practice = getPractice(cue.practiceId);
      await Notifications.scheduleNotificationAsync({
        identifier: `cue-${at.getTime()}`,
        content: {
          title: settings.discreetPreviews ? 'Return' : cue.title,
          body: settings.discreetPreviews ? 'A short moment is ready.' : cue.body,
          data: { route: '/pause', practiceId: practice?.id ?? cue.practiceId },
          sound: false,
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: at,
          channelId: CHANNEL,
        },
      });
      scheduled++;
    }
  }
  return scheduled;
}

export async function cancelCues(): Promise<void> {
  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
  } catch {
    /* native module unavailable in this environment */
  }
}
