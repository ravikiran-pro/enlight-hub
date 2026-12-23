import { Platform } from 'react-native';

/**
 * Return's visual identity: warm paper and deep indigo, with a single lamp-coloured
 * point as the recurring motif. Light is the morning page; dark is the room at night.
 */
export interface Palette {
  bg: string;
  surface: string;
  ink: string;
  muted: string;
  line: string;
  accent: string; // the lamp: primary actions and the motif
  accentInk: string; // text on accent
  calm: string; // secondary, indigo
  danger: string;
}

export const LIGHT: Palette = {
  bg: '#F5F0E6',
  surface: '#EDE6D6',
  ink: '#1C1A27',
  muted: '#6B6577',
  line: '#D8CFBC',
  accent: '#B8642E',
  accentInk: '#FFF8EE',
  calm: '#3D3A5C',
  danger: '#9B2F2F',
};

export const DARK: Palette = {
  bg: '#100F18',
  surface: '#1B1A28',
  ink: '#EEE7D6',
  muted: '#A19BAE',
  line: '#2E2B3F',
  accent: '#E9B872',
  accentInk: '#1A1410',
  calm: '#9A96C4',
  danger: '#E38B8B',
};

export const serif = Platform.select({ ios: 'Georgia', android: 'serif', default: 'serif' }) as string;

export const type = {
  display: { fontFamily: serif, fontSize: 34, lineHeight: 40, fontWeight: '400' as const, letterSpacing: -0.4 },
  title: { fontFamily: serif, fontSize: 24, lineHeight: 30, fontWeight: '400' as const },
  heading: { fontSize: 17, lineHeight: 24, fontWeight: '600' as const },
  body: { fontSize: 16, lineHeight: 24, fontWeight: '400' as const },
  small: { fontSize: 14, lineHeight: 20, fontWeight: '400' as const },
  label: { fontSize: 12, lineHeight: 16, fontWeight: '600' as const, letterSpacing: 1.1, textTransform: 'uppercase' as const },
};

export const space = { xs: 4, sm: 8, md: 16, lg: 24, xl: 36, xxl: 56 } as const;
export const radius = { sm: 10, md: 16, pill: 999 } as const;
/** Minimum touch target, per platform guidance. */
export const TOUCH = 48;
