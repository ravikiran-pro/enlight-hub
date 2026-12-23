import Constants from 'expo-constants';
import * as Updates from 'expo-updates';
import { Platform } from 'react-native';
import { noteError } from './last-error';

export const updatesOn = Platform.OS !== 'web' && Updates.isEnabled;
/** True in Expo Go, the browser preview and the preview APK. False in an app from a store. */
export const isTestVersion = !updatesOn || Updates.channel === 'preview';

/** Which version is running. Short enough to read out loud. */
export function versionLine(): string {
  const version = Constants.expoConfig?.version ?? '?';
  if (!updatesOn) return `${version} (Expo Go / preview)`;
  const when = Updates.createdAt ? ` ${Updates.createdAt.toISOString().slice(0, 16).replace('T', ' ')} UTC` : '';
  return `${version} · ${Updates.isEmbeddedLaunch ? 'APK' : 'update'} ${(Updates.updateId ?? '').slice(0, 8)}${when}`;
}


/** Look for a newer version and open it. Everything written stays: only the program changes. */
export async function getNewest(): Promise<'newest' | 'failed'> {
  try {
    const found = await Updates.checkForUpdateAsync();
    if (!found.isAvailable) return 'newest';
    await Updates.fetchUpdateAsync();
    await Updates.reloadAsync();
    return 'newest';
  } catch (e) {
    noteError(e, 'update');
    return 'failed';
  }
}
