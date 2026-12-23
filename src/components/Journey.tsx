import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import Svg, { Circle, Defs, Ellipse, G, Line, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { t } from '../i18n';
import { space } from '../theme';
import { Body, Heading, Title, buzz, useReduceMotion } from './ui';

const INK = '#EEE7D6';
const LAMP = '#E9B872';
const NIGHT = '#0C0B14';
const SCENE_MS = 3100;
const HOLD_MS = 2500;

const LINES = ['All of this is going on right now.', 'One small world in it.', 'One room on that world.', 'One hand, holding this.'];

/** Fixed pseudo-random numbers, so every open looks the same and nothing flickers. */
const rnd = (n: number) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };

/** Two spiral arms with some scatter. */
const STARS = Array.from({ length: 190 }, (_, i) => {
  const far = Math.pow(rnd(i + 1), 0.7);
  const a = far * 4.6 + (i % 2) * Math.PI + (rnd(i + 500) - 0.5) * 0.9;
  const r = 14 + far * 138;
  return { x: 160 + Math.cos(a) * r, y: 160 + Math.sin(a) * r * 0.5, r: 0.5 + rnd(i + 900) * 1.3, o: 0.3 + rnd(i + 1300) * 0.6 };
});

/**
 * From a galaxy to the hand on the glass, in about twelve seconds. It can be skipped
 * from the first moment. With reduced motion only the last still picture is shown.
 */
export function Journey({ onDone }: { onDone: () => void }) {
  const reduce = useReduceMotion();
  const { width, height } = useWindowDimensions();
  const [scene, setScene] = useState(0);
  const at = reduce ? 3 : scene;
  const v = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (reduce) return;
    v.setValue(0);
    const anim = Animated.timing(v, { toValue: 1, duration: SCENE_MS, easing: Easing.linear, useNativeDriver: true });
    anim.start(({ finished }) => finished && scene < 3 && setScene(scene + 1));
    return () => anim.stop();
  }, [scene, reduce, v]);

  // Small phones need room for the light below the sentence.
  const size = Math.min(width, 420, height < 700 ? height * 0.36 : height * 0.5);
  const last = at === 3;
  return (
    <View style={styles.page}>
      <View style={styles.top}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('Skip')} onPress={onDone} hitSlop={16} style={{ padding: space.sm }}>
          <Body style={{ color: INK }}>Skip</Body>
        </Pressable>
      </View>
      <View style={styles.middle}>
        <Animated.View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={{
            pointerEvents: 'none',
            width: size,
            height: size,
            opacity: reduce ? 1 : v.interpolate({ inputRange: [0, 0.18, 0.86, 1], outputRange: [0, 1, 1, last ? 1 : 0] }),
            transform: [{ scale: reduce || last ? 1 : v.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1.5] }) }],
          }}
        >
          <Svg width="100%" height="100%" viewBox="0 0 320 320">{[<Galaxy key="g" />, <World key="w" />, <Room key="r" />, <Hand key="h" />][at]}</Svg>
        </Animated.View>
        <Title accessibilityLiveRegion="polite" style={{ color: INK, textAlign: 'center' }}>{LINES[at]!}</Title>
      </View>
      <View style={{ minHeight: 230, justifyContent: 'center' }}>{last ? <Hold onDone={onDone} /> : null}</View>
    </View>
  );
}

/** The point of light the whole app returns to. Hold it and feel the glass. */
function Hold({ onDone }: { onDone: () => void }) {
  const reduce = useReduceMotion();
  const v = useRef(new Animated.Value(0)).current;
  const [state, setState] = useState<'wait' | 'holding' | 'held'>('wait');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const down = () => {
    if (state === 'held') return;
    setState('holding');
    buzz();
    Animated.timing(v, { toValue: 1, duration: HOLD_MS, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
    timer.current = setTimeout(() => { setState('held'); buzz('success'); }, HOLD_MS);
  };
  const up = () => {
    if (state !== 'holding') return;
    if (timer.current) clearTimeout(timer.current);
    setState('wait');
    Animated.timing(v, { toValue: 0, duration: 300, useNativeDriver: true }).start();
  };
  return (
    <View style={{ alignItems: 'center', gap: space.md }}>
      <Pressable accessibilityRole="button" accessibilityLabel={t('Hold the point of light')} accessibilityActions={[{ name: 'activate' }]} onAccessibilityAction={() => setState('held')} onPressIn={down} onPressOut={up} style={styles.hold}>
        <Animated.View style={[styles.glow, { opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.18, 0.5] }), transform: [{ scale: reduce ? 1 : v.interpolate({ inputRange: [0, 1], outputRange: [0.55, 1] }) }] }]} />
        <View style={styles.point} />
      </Pressable>
      <Body style={{ color: INK, textAlign: 'center', maxWidth: 300 }}>
        {state === 'held' ? 'That was it. You were here for a moment.' : state === 'holding' ? 'Feel the glass under your finger.' : 'Rest a finger on the light.'}
      </Body>
      {state === 'held' ? (
        <Pressable accessibilityRole="button" onPress={onDone} style={styles.go}>
          <Heading style={{ color: NIGHT }}>Go on</Heading>
        </Pressable>
      ) : null}
    </View>
  );
}

function Galaxy() {
  return (
    <G>
      <Defs>
        <RadialGradient id="core" cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor={LAMP} stopOpacity="0.9" />
          <Stop offset="1" stopColor={LAMP} stopOpacity="0" />
        </RadialGradient>
      </Defs>
      <Ellipse cx={160} cy={160} rx={70} ry={34} fill="url(#core)" />
      {STARS.map((s, i) => <Circle key={i} cx={s.x} cy={s.y} r={s.r} fill={i % 7 === 0 ? LAMP : INK} opacity={s.o} />)}
    </G>
  );
}

function World() {
  return (
    <G>
      {STARS.slice(0, 40).map((s, i) => <Circle key={i} cx={rnd(i + 40) * 320} cy={rnd(i + 80) * 320} r={s.r * 0.8} fill={INK} opacity={0.4} />)}
      <Circle cx={160} cy={160} r={82} fill="#23304E" />
      <Path d="M112 122c18-14 34-6 40 6s-10 18-4 30-22 24-34 8-16-32-2-44z" fill="#5C7A66" />
      <Path d="M176 96c20 4 44 22 48 44s-18 20-30 12-8-20-20-26-14-32 2-30z" fill="#5C7A66" />
      <Path d="M168 184c14-4 30 4 28 18s-22 28-32 20-8-34 4-38z" fill="#5C7A66" />
      <Path d="M160 78a82 82 0 0 1 0 164a104 104 0 0 0 0-164z" fill={NIGHT} opacity={0.55} />
      <Circle cx={196} cy={148} r={2.6} fill={LAMP} />
    </G>
  );
}

function Room() {
  return (
    <G stroke={INK} strokeWidth={2} fill="none" strokeLinecap="round" strokeLinejoin="round">
      <Path d="M50 60h220v190H50z" opacity={0.5} />
      <Rect x={74} y={84} width={70} height={76} />
      <Line x1={109} y1={84} x2={109} y2={160} />
      <Line x1={74} y1={122} x2={144} y2={122} />
      <Circle cx={92} cy={102} r={5} fill={INK} stroke="none" opacity={0.7} />
      <Path d="M182 250v-52h62v52M182 198c0-26 62-26 62 0" />
      <Circle cx={213} cy={155} r={14} />
      <Path d="M192 214l14 4M234 214l-14 4" />
      <Rect x={206} y={204} width={12} height={18} rx={2} fill={LAMP} stroke="none" />
    </G>
  );
}

function Hand() {
  return (
    <G strokeLinecap="round" strokeLinejoin="round">
      <Path d="M92 300c-6-40-10-64-4-92 4-18 18-20 22-6l6 26" stroke={INK} strokeWidth={3} fill="none" />
      <Rect x={112} y={64} width={98} height={186} rx={16} fill="#17152A" stroke={INK} strokeWidth={3} />
      <Circle cx={161} cy={150} r={26} fill={LAMP} opacity={0.18} />
      <Circle cx={161} cy={150} r={8} fill={LAMP} />
      <Path d="M210 118c16-4 22 4 16 14M210 146c18-4 24 6 16 16M210 176c16-4 22 6 14 16M210 206c12-2 18 6 10 14" stroke={INK} strokeWidth={3} fill="none" />
      <Path d="M222 222c4 30-6 50-10 78" stroke={INK} strokeWidth={3} fill="none" />
    </G>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: NIGHT, paddingTop: 44, paddingBottom: space.lg, paddingHorizontal: space.md },
  top: { alignItems: 'flex-end', zIndex: 2 },
  middle: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.md },
  hold: { width: 120, height: 120, alignItems: 'center', justifyContent: 'center' },
  glow: { position: 'absolute', width: 120, height: 120, borderRadius: 60, backgroundColor: LAMP },
  go: { minWidth: 180, minHeight: 50, borderRadius: 25, backgroundColor: LAMP, alignItems: 'center', justifyContent: 'center' },
  point: { width: 16, height: 16, borderRadius: 8, backgroundColor: LAMP },
});
