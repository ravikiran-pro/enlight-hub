import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';
import type { AppUse } from '../domain/usage';

/**
 * Things that need the app's own native part. Expo Go, iPhones and browsers do not have it,
 * so every call here says “not available” instead of failing, and every feature has
 * another way in.
 */
interface ReturnDevice {
  usageAllowed(): boolean;
  openUsageSettings(): void;
  usageBetween(from: number, to: number): Promise<AppUse[]>;
  setWidgetLine(line: string): void;
  setShortcuts(items: Array<{ id: string; label: string; link: string }>): void;
}

const native = Platform.OS === 'android' ? requireOptionalNativeModule<ReturnDevice>('ReturnDevice') : null;

function safely<T>(work: (d: ReturnDevice) => T, otherwise: T): T {
  if (!native) return otherwise;
  try {
    return work(native);
  } catch {
    return otherwise;
  }
}

export const hasDevicePart = (): boolean => native !== null;
export const usageAllowed = (): boolean => safely((d) => d.usageAllowed(), false);
export const openUsageSettings = (): boolean => safely((d) => { d.openUsageSettings(); return true; }, false);
export const setWidgetLine = (line: string): void => safely((d) => d.setWidgetLine(line), undefined);
export const setShortcuts = (items: Array<{ id: string; label: string; link: string }>): void => safely((d) => d.setShortcuts(items), undefined);

export async function usageBetween(from: number, to: number): Promise<AppUse[]> {
  if (!native) return [];
  try {
    return await native.usageBetween(from, to);
  } catch {
    return [];
  }
}
