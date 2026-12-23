import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

/** Voice notes are files in the app's own folder. They never go into an export or a request. */
const folder = () => new Directory(Paths.document, 'voice');

export const voiceSupported = Platform.OS !== 'web';

/** Move a finished recording out of the temporary folder. Returns its file name. */
export async function keepRecording(uri: string, id: string): Promise<string> {
  const dir = folder();
  if (!dir.exists) dir.create({ intermediates: true });
  const from = new File(uri);
  const name = `${id}${from.extension || '.m4a'}`;
  await from.move(new File(dir, name));
  return name;
}

export const voiceUri = (name: string): string => new File(folder(), name).uri;

export function deleteVoice(name: string): void {
  if (!voiceSupported) return;
  try {
    const f = new File(folder(), name);
    if (f.exists) f.delete();
  } catch {
    /* already gone */
  }
}

export function deleteAllVoice(): void {
  if (!voiceSupported) return;
  try {
    const dir = folder();
    if (dir.exists) dir.delete();
  } catch {
    /* already gone */
  }
}

export async function shareVoice(name: string): Promise<void> {
  if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(voiceUri(name), { mimeType: 'audio/mp4' });
}
