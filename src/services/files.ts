import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform, Share } from 'react-native';

/** Hand a file to the person. They choose where it goes. Returns false when this device cannot. */
export async function saveFile(name: string, contents: string): Promise<boolean> {
  if (Platform.OS === 'web') {
    const url = URL.createObjectURL(new Blob([contents], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    return true;
  }
  if (!(await Sharing.isAvailableAsync())) return false;
  const file = new File(Paths.cache, name);
  file.create({ overwrite: true });
  try {
    file.write(contents);
    await Sharing.shareAsync(file.uri, { mimeType: 'application/json' });
  } finally {
    // Do not leave a readable copy behind in the cache.
    if (file.exists) file.delete();
  }
  return true;
}

/** Let the person pick a file and return its text, or null if they changed their mind. */
export async function pickTextFile(): Promise<string | null> {
  const r = await DocumentPicker.getDocumentAsync({ type: ['application/json', 'text/plain', '*/*'], copyToCacheDirectory: true, multiple: false });
  const asset = r.canceled ? undefined : r.assets[0];
  if (!asset) return null;
  if (Platform.OS === 'web') return asset.file ? asset.file.text() : null;
  const file = new File(asset.uri);
  try {
    return await file.text();
  } finally {
    if (file.exists) file.delete();
  }
}

/** Open the share sheet with plain text the person has just read. */
export async function shareText(message: string): Promise<boolean> {
  if (Platform.OS === 'web') {
    try {
      await navigator.clipboard.writeText(message);
      return true;
    } catch {
      return false;
    }
  }
  const r = await Share.share({ message });
  return r.action !== Share.dismissedAction;
}
