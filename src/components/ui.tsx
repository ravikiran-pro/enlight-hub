import * as Haptics from 'expo-haptics';
import React, { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  useColorScheme,
  type PressableProps,
  type TextInputProps,
  type TextProps,
  type ViewStyle,
} from 'react-native';
import { DARK, LIGHT, radius, space, TOUCH, type, type Palette } from '../theme';
import { useStore } from '../state/store';
import { getLanguage, t } from '../i18n';

/** Theme follows the system, unless the person chose one in Settings. */
export function useColors(): Palette {
  const system = useColorScheme();
  const { profile } = useStore();
  const mode = profile.themeMode;
  const dark = mode === 'dark' || (mode === 'system' && system === 'dark');
  return dark ? DARK : LIGHT;
}

export function useReduceMotion(): boolean {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled().then((v) => mounted && setReduce(v)).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', (v) => setReduce(v));
    return () => {
      mounted = false;
      sub.remove();
    };
  }, []);
  return reduce;
}

/** Haptics are optional and never block the interaction. */
let hapticsOn = true;
export function setHapticsEnabled(on: boolean) {
  hapticsOn = on;
}
export function buzz(kind: 'light' | 'success' = 'light'): void {
  if (!hapticsOn) return;
  const pending =
    kind === 'success'
      ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      : Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  pending.catch(() => {});
}

export function Screen({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  const c = useColors();
  return <View style={[{ flex: 1, backgroundColor: c.bg, paddingHorizontal: space.md }, style]}>{children}</View>;
}

/** `raw` marks the person's own words, which are never translated. */
export type CopyProps = TextProps & { raw?: boolean };

function translated(children: React.ReactNode): React.ReactNode {
  if (typeof children === 'string') return t(children);
  if (Array.isArray(children)) return children.map((x) => (typeof x === 'string' ? t(x) : x));
  return children;
}

export function Display({ children, style, raw, ...rest }: CopyProps) {
  const c = useColors();
  return (
    <Text accessibilityRole="header" style={[type.display, { color: c.ink }, style]} {...rest}>
      {raw ? children : translated(children)}
    </Text>
  );
}

export function Title({ children, style, raw, ...rest }: CopyProps) {
  const c = useColors();
  return (
    <Text accessibilityRole="header" style={[type.title, { color: c.ink }, style]} {...rest}>
      {raw ? children : translated(children)}
    </Text>
  );
}

export function Heading({ children, style, raw, ...rest }: CopyProps) {
  const c = useColors();
  return (
    <Text style={[type.heading, { color: c.ink }, style]} {...rest}>
      {raw ? children : translated(children)}
    </Text>
  );
}

export function Body({ children, style, raw, ...rest }: CopyProps) {
  const c = useColors();
  return (
    <Text style={[type.body, { color: c.ink }, style]} {...rest}>
      {raw ? children : translated(children)}
    </Text>
  );
}

export function Muted({ children, style, raw, ...rest }: CopyProps) {
  const c = useColors();
  return (
    <Text style={[type.small, { color: c.muted }, style]} {...rest}>
      {raw ? children : translated(children)}
    </Text>
  );
}

export function Label({ children, style, raw, ...rest }: CopyProps) {
  const c = useColors();
  return (
    // Spaced letters pull Tamil vowel signs away from their consonants.
    <Text style={[type.label, { color: c.accent }, getLanguage() === 'ta' && { letterSpacing: 0 }, style]} {...rest}>
      {raw ? children : translated(children)}
    </Text>
  );
}

interface ButtonProps extends Omit<PressableProps, 'style'> {
  label: string;
  quiet?: boolean;
  disabled?: boolean;
  style?: ViewStyle;
  haptic?: boolean;
}

export function Button({ label: text, quiet = false, disabled = false, style, onPress, haptic = true, ...rest }: ButtonProps) {
  const c = useColors();
  const label = t(text);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={(e) => {
        if (haptic) buzz();
        onPress?.(e);
      }}
      style={({ pressed }) => [
        styles.button,
        quiet
          ? { borderWidth: StyleSheet.hairlineWidth, borderColor: c.line, backgroundColor: 'transparent' }
          : { backgroundColor: c.accent },
        disabled && { opacity: 0.45 },
        pressed && { opacity: 0.8, transform: [{ scale: 0.985 }] },
        style,
      ]}
      {...rest}
    >
      <Text style={[type.heading, { color: quiet ? c.ink : c.accentInk, textAlign: 'center' }]}>{label}</Text>
    </Pressable>
  );
}

export function Chip({ label: text, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  const c = useColors();
  const label = t(text);
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={label}
      onPress={() => {
        buzz();
        onPress();
      }}
      style={[
        styles.chip,
        { borderColor: selected ? c.accent : c.line, backgroundColor: selected ? c.surface : 'transparent' },
      ]}
    >
      <Text style={[type.small, { color: selected ? c.ink : c.muted, fontWeight: selected ? '600' : '400' }]}>{label}</Text>
    </Pressable>
  );
}

export function Field(props: TextInputProps & { label?: string }) {
  const c = useColors();
  const { label, style, placeholder, ...rest } = props;
  return (
    <View style={{ gap: space.xs }}>
      {label ? <Muted>{label}</Muted> : null}
      <TextInput
        accessibilityLabel={label ? t(label) : undefined}
        placeholder={placeholder ? t(placeholder) : undefined}
        placeholderTextColor={c.muted}
        multiline
        style={[
          type.body,
          styles.input,
          { color: c.ink, borderColor: c.line, backgroundColor: c.surface },
          style,
        ]}
        {...rest}
      />
    </View>
  );
}

/** Pick one of a few answers. Tapping the chosen one again clears it when `clearable`. */
export function Choice<T extends string>({ options, value, onChange, clearable = false }: {
  options: ReadonlyArray<{ id: T; label: string }>;
  value: T | null;
  onChange: (v: T | null) => void;
  clearable?: boolean;
}) {
  return (
    <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
      {options.map((o) => (
        <Chip key={o.id} label={o.label} selected={value === o.id} onPress={() => onChange(clearable && value === o.id ? null : o.id)} />
      ))}
    </View>
  );
}

/** A quiet text action. */
export function TextLink({ label, onPress, danger = false }: { label: string; onPress: () => void; danger?: boolean }) {
  const c = useColors();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={t(label)} onPress={onPress} hitSlop={10} style={{ alignSelf: 'flex-start', minHeight: 36, justifyContent: 'center' }}>
      <Muted style={{ color: danger ? c.danger : c.accent }}>{label}</Muted>
    </Pressable>
  );
}

/** A labelled block. */
export function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: space.md }}>
      <Label>{title}</Label>
      {children}
    </View>
  );
}

/**
 * The recurring motif: a single point of light. It breathes slowly, or stays
 * still when reduced motion is on.
 */
export function Lamp({ size = 14 }: { size?: number }) {
  const c = useColors();
  const reduce = useReduceMotion();
  const pulse = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduce) {
      pulse.setValue(0.5);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 2400, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: 2400, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [reduce, pulse]);

  const scale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.35] });
  const opacity = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.55, 1] });
  return (
    <View accessibilityElementsHidden importantForAccessibility="no" style={{ width: size * 3, height: size * 3, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View
        style={{
          position: 'absolute',
          width: size * 2.6,
          height: size * 2.6,
          borderRadius: size * 1.3,
          backgroundColor: c.accent,
          opacity: 0.18,
          transform: [{ scale }],
        }}
      />
      <Animated.View
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: c.accent,
          opacity,
          shadowColor: c.accent,
          shadowOpacity: 0.9,
          shadowRadius: 12,
          shadowOffset: { width: 0, height: 0 },
        }}
      />
    </View>
  );
}

export function Rule() {
  const c = useColors();
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: c.line, marginVertical: space.md }} />;
}

export const styles = StyleSheet.create({
  button: {
    minHeight: TOUCH,
    borderRadius: radius.pill,
    paddingHorizontal: space.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chip: {
    minHeight: 40,
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth * 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: {
    minHeight: TOUCH,
    borderRadius: radius.sm,
    borderWidth: StyleSheet.hairlineWidth * 2,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
});
