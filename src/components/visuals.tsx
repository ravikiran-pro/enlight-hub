import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, Ellipse, Path, Rect } from 'react-native-svg';
import type { BodyMark, Practice } from '../domain/types';
import { t } from '../i18n';
import { space } from '../theme';
import { Body, Lamp, Muted, useColors, useReduceMotion } from './ui';

/** What is shown while a practice runs. Each has a still version for reduced motion. */
export function PracticeVisual({ practice, running }: { practice: Practice; running: boolean }) {
  if (practice.visual === 'breath') return <Breath running={running} />;
  if (practice.visual === 'point') return <Point />;
  if (practice.visual === 'edges') return <Edges running={running} />;
  return <Lamp size={running ? 18 : 12} />;
}

/** Five seconds open, five seconds closed, with no hold. */
function Breath({ running }: { running: boolean }) {
  const c = useColors();
  const reduce = useReduceMotion();
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!running || reduce) return;
    const leg = (toValue: number) => Animated.timing(v, { toValue, duration: 5000, easing: Easing.inOut(Easing.sin), useNativeDriver: true });
    const loop = Animated.loop(Animated.sequence([leg(1), leg(0)]));
    loop.start();
    return () => loop.stop();
  }, [running, reduce, v]);
  if (reduce) {
    return (
      <View style={styles.stage}>
        <View style={[styles.ring, { borderColor: c.accent }]} />
        <Muted>Breathe at your own pace.</Muted>
      </View>
    );
  }
  return (
    <View accessibilityElementsHidden importantForAccessibility="no" style={styles.stage}>
      <Animated.View style={[styles.ring, { borderColor: c.accent, backgroundColor: c.accent, opacity: 0.35, transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.45, 1] }) }] }]} />
    </View>
  );
}

function Point() {
  const c = useColors();
  return (
    <View accessibilityElementsHidden importantForAccessibility="no" style={styles.stage}>
      <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: c.accent }} />
    </View>
  );
}

/** A centre to rest on, with slow soft lights near the edge of sight. No flashing. */
function Edges({ running }: { running: boolean }) {
  const c = useColors();
  const reduce = useReduceMotion();
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!running || reduce) return;
    const loop = Animated.loop(Animated.timing(v, { toValue: 4, duration: 24000, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [running, reduce, v]);
  const corners = [{ top: 0, left: 0 }, { top: 0, right: 0 }, { bottom: 0, right: 0 }, { bottom: 0, left: 0 }];
  return (
    <View accessibilityElementsHidden importantForAccessibility="no" style={[styles.stage, { width: '100%', height: 240 }]}>
      <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: c.ink }} />
      {corners.map((pos, i) => (
        <Animated.View
          key={i}
          style={[{ position: 'absolute', width: 28, height: 28, borderRadius: 14, backgroundColor: c.accent }, pos, {
            opacity: reduce ? 0.35 : v.interpolate({ inputRange: [i, i + 0.5, i + 1], outputRange: [0.05, 0.7, 0.05], extrapolate: 'clamp' }),
          }]}
        />
      ))}
    </View>
  );
}

export const BODY_PARTS = [
  { id: 'head', label: 'Head' },
  { id: 'face', label: 'Face and jaw' },
  { id: 'throat', label: 'Throat and neck' },
  { id: 'shoulders', label: 'Shoulders' },
  { id: 'chest', label: 'Chest' },
  { id: 'belly', label: 'Belly' },
  { id: 'hands', label: 'Arms and hands' },
  { id: 'hips', label: 'Hips' },
  { id: 'legs', label: 'Legs' },
  { id: 'feet', label: 'Feet' },
] as const;

const NEXT: Record<string, BodyMark | null> = { none: 'neutral', neutral: 'tense', tense: 'pleasant', pleasant: null };
const MARK_LABEL: Record<BodyMark, string> = { neutral: 'Something, neutral', tense: 'Tight or unpleasant', pleasant: 'Pleasant' };

/**
 * An optional body outline. Tapping a place moves through neutral, tight, pleasant
 * and unmarked. The list beside it does the same for screen readers.
 */
export function BodyOutline({ marks, onChange }: { marks: Record<string, BodyMark>; onChange: (m: Record<string, BodyMark>) => void }) {
  const c = useColors();
  const tap = (id: string) => {
    const next = NEXT[marks[id] ?? 'none'] ?? null;
    const rest = Object.fromEntries(Object.entries(marks).filter(([k]) => k !== id));
    onChange(next ? { ...rest, [id]: next } : rest);
  };
  const fill = (id: string) => (marks[id] === 'tense' ? c.danger : marks[id] === 'pleasant' ? c.accent : marks[id] === 'neutral' ? c.calm : c.surface);
  const part = (id: string) => ({ fill: fill(id), stroke: c.line, strokeWidth: 1.5, onPress: () => tap(id) });
  return (
    <View style={{ gap: space.sm }}>
      <View style={{ flexDirection: 'row', gap: space.md }}>
        <Svg width={130} height={300} viewBox="0 0 130 300" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Path d="M45 26a20 20 0 0 1 40 0z" {...part('head')} />
          <Path d="M45 27h40v8a20 18 0 0 1-40 0z" {...part('face')} />
          <Rect x={56} y={52} width={18} height={12} rx={4} {...part('throat')} />
          <Path d="M56 64h18l24 9v13H32V73z" {...part('shoulders')} />
          <Rect x={40} y={87} width={50} height={35} rx={6} {...part('chest')} />
          <Rect x={42} y={123} width={46} height={30} rx={6} {...part('belly')} />
          <Path d="M30 86h9l-4 60-6 22a6 6 0 0 1-11-3z" {...part('hands')} />
          <Path d="M100 86h-9l4 60 6 22a6 6 0 0 0 11-3z" {...part('hands')} />
          <Path d="M41 154h48l3 22H38z" {...part('hips')} />
          <Path d="M39 177h25l-3 90H46z" {...part('legs')} />
          <Path d="M91 177H66l3 90h15z" {...part('legs')} />
          <Ellipse cx={50} cy={276} rx={12} ry={8} {...part('feet')} />
          <Ellipse cx={80} cy={276} rx={12} ry={8} {...part('feet')} />
          <Circle cx={65} cy={30} r={0.1} fill="none" />
        </Svg>
        <View style={{ flex: 1 }}>
          {BODY_PARTS.map((p) => (
            <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={`${t(p.label)}: ${marks[p.id] ? t(MARK_LABEL[marks[p.id]!]) : t('Not marked')}`} onPress={() => tap(p.id)} style={{ minHeight: 30, justifyContent: 'center' }}>
              <Body raw style={{ fontSize: 14, lineHeight: 20, color: marks[p.id] ? c.ink : c.muted }}>
                {t(p.label)}{marks[p.id] ? ` · ${t(MARK_LABEL[marks[p.id]!])}` : ''}
              </Body>
            </Pressable>
          ))}
        </View>
      </View>
      <Muted>Tap a place once for neutral, twice for tight, three times for pleasant. Leave out anything you like.</Muted>
    </View>
  );
}

const styles = StyleSheet.create({
  stage: { height: 200, alignItems: 'center', justifyContent: 'center', gap: space.md },
  ring: { width: 180, height: 180, borderRadius: 90, borderWidth: 2 },
});
