import React from 'react';
import { Pressable, StyleSheet, Switch, View } from 'react-native';
import { t } from '../i18n';
import { space } from '../theme';
import { Body, Heading, useColors } from './ui';

export function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  const c = useColors();
  return (
    <View style={[styles.row, { borderColor: c.line }]}>
      <Body style={{ flex: 1 }}>{label}</Body>
      <Switch accessibilityLabel={t(label)} value={value} onValueChange={onChange} trackColor={{ false: c.line, true: c.accent }} thumbColor={c.bg} {...({ activeThumbColor: c.bg } as object)} />
    </View>
  );
}

export function Stepper({ label, value, onMinus, onPlus, less = 'Earlier', more = 'Later' }: { label: string; value: string; onMinus: () => void; onPlus: () => void; less?: string; more?: string }) {
  const c = useColors();
  return (
    <View style={[styles.row, { borderColor: c.line }]}>
      <Body style={{ flex: 1 }}>{label}</Body>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs }}>
        <Pressable accessibilityRole="button" accessibilityLabel={`${t(less)}: ${t(label)}`} onPress={onMinus} style={styles.step}>
          <Heading>−</Heading>
        </Pressable>
        <Body raw style={{ minWidth: 60, textAlign: 'center', fontVariant: ['tabular-nums'] }}>{value}</Body>
        <Pressable accessibilityRole="button" accessibilityLabel={`${t(more)}: ${t(label)}`} onPress={onPlus} style={styles.step}>
          <Heading>+</Heading>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: space.sm, minHeight: 48, gap: space.md },
  step: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
});
