import * as Notifications from 'expo-notifications';
import { openDatabaseAsync } from 'expo-sqlite';
import * as TaskManager from 'expo-task-manager';
import { Platform } from 'react-native';
import { DB_NAME, migrate } from '../data/db';
import { loadReminders } from '../data/repo';
import { CUE_TASK, handleCueAnswer, type CueData } from './notifications';

/**
 * Android runs this when “Noticed” or “Later” is tapped while the app is closed.
 * It must be defined at the top of the app, before anything is rendered.
 */
if (Platform.OS === 'android') {
  TaskManager.defineTask<Notifications.NotificationTaskPayload>(CUE_TASK, async ({ data }) => {
    if (!data || !('actionIdentifier' in data)) return;
    const response = data as Notifications.NotificationResponse;
    const db = await openDatabaseAsync(DB_NAME);
    await migrate(db);
    await handleCueAnswer(db, await loadReminders(db), response.actionIdentifier, response.notification.request.content.data as CueData);
  });
  Notifications.registerTaskAsync(CUE_TASK).catch(() => undefined);
}
