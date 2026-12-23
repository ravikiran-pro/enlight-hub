import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { AppState } from 'react-native';
import { t } from '../i18n';
import { noteError } from './last-error';

/** The bell and the rain were synthesised for Return, so no recording rights are involved. */
let bell: AudioPlayer | null = null;
let rain: AudioPlayer | null = null;
let rung = false;

/** Rain takes over the sound so Android lets it go on with the screen locked. A bell does not stop music. */
async function mode(forRain: boolean): Promise<void> {
  await setAudioModeAsync({ playsInSilentMode: true, interruptionMode: forRain ? 'doNotMix' : 'mixWithOthers', shouldPlayInBackground: true });
}

/** Load the bell before it is needed, so it is ready at the end of a practice. */
export async function prepareSound(): Promise<void> {
  try {
    await mode(false);
    bell ??= createAudioPlayer(require('../../assets/sounds/bell.m4a'));
  } catch (e) {
    noteError(e, 'sound');
  }
}

/** Returns false when it could not be played. The reason goes into a problem report. */
export async function ringBell(): Promise<boolean> {
  try {
    if (!rain?.playing) await mode(false);
    bell ??= createAudioPlayer(require('../../assets/sounds/bell.m4a'));
    // A player that has not loaded yet cannot seek, and starts at the beginning anyway.
    if (rung && bell.isLoaded) await bell.seekTo(0).catch((e: unknown) => noteError(e, 'bell seek'));
    bell.volume = 1;
    bell.play();
    rung = true;
    return true;
  } catch (e) {
    noteError(e, 'bell');
    bell = null;
    rung = false;
    return false;
  }
}

/** Only while the app is in front. With the screen locked, the notification brings its own bell. */
export const ringIfOpen = async (): Promise<void> => {
  if (AppState.currentState === 'active') await ringBell();
};

export async function startRain(): Promise<boolean> {
  try {
    await mode(true);
    rain ??= createAudioPlayer(require('../../assets/sounds/rain.m4a'));
    rain.loop = true;
    rain.volume = 0.7;
    rain.play();
  } catch (e) {
    noteError(e, 'rain');
    rain = null;
    return false;
  }
  try {
    rain.setActiveForLockScreen(true, { title: t('Soft rain'), artist: 'Return' });
  } catch (e) {
    // Expo Go may refuse. The rain still plays while the app is open.
    noteError(e, 'rain lock screen');
  }
  return true;
}

export function stopRain(): void {
  if (!rain) return;
  try {
    rain.pause();
    rain.setActiveForLockScreen(false);
  } catch (e) {
    noteError(e, 'rain stop');
  }
}
