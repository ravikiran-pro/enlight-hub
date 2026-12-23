import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';

/** The bell and the rain were synthesised for Return, so no recording rights are involved. */
let bell: AudioPlayer | null = null;
let rain: AudioPlayer | null = null;

async function mode(): Promise<void> {
  // Sound continues with the screen locked, and never stops the person's own music.
  await setAudioModeAsync({ playsInSilentMode: true, interruptionMode: 'mixWithOthers', shouldPlayInBackground: true }).catch(() => undefined);
}

export async function ringBell(): Promise<void> {
  try {
    await mode();
    bell ??= createAudioPlayer(require('../../assets/sounds/bell.m4a'));
    await bell.seekTo(0);
    bell.play();
  } catch {
    /* A missing bell never interrupts a practice. */
  }
}

export async function startRain(): Promise<void> {
  try {
    await mode();
    rain ??= createAudioPlayer(require('../../assets/sounds/rain.m4a'));
    rain.loop = true;
    rain.volume = 0.6;
    rain.play();
  } catch {
    /* as above */
  }
}

export function stopRain(): void {
  rain?.pause();
}
