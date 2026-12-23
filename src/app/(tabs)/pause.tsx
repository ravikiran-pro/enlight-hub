import { router } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Body, Button, Chip, Display, Field, Heading, Label, Muted, Rule, Screen, useColors } from '../../components/ui';
import { PRACTICES } from '../../domain/practices';
import type { Entry } from '../../domain/types';
import { logicalDayKey } from '../../domain/time';
import { useStore } from '../../state/store';
import { space } from '../../theme';

const FAMILY_LABEL: Record<string, string> = {
  meditation: 'Meditation',
  attention: 'Attention',
  habits: 'Habits',
  daily_life: 'Daily life',
  inquiry: 'Inquiry',
  daily_rhythm: 'Daily rhythm',
  onboarding: 'Start',
  map_and_ai: 'Map',
};

/**
 * Pause: start an interactive practice, or record a return you made on your own.
 * Only practices in the First app and Pilot phases are shown.
 */
export default function Pause() {
  const c = useColors();
  const { reminders, addEntry } = useStore();
  const [timing, setTiming] = useState<'before' | 'during' | 'after' | null>(null);
  const [note, setNote] = useState('');
  const [saved, setSaved] = useState(false);

  const reachable = PRACTICES.filter((p) => p.phase === 'First app' || p.phase === 'Pilot');
  const families = Array.from(new Set(reachable.map((p) => p.family)));

  const saveReturn = async () => {
    const now = Date.now();
    const entry: Entry = {
      id: `ret-${now}`,
      kind: 'return',
      createdAt: now,
      dayKey: logicalDayKey(new Date(now), reminders.window.startMinute),
      situation: timing ? `Noticed ${timing} the action` : '',
      feeling: '',
      thought: '',
      action: note.trim(),
      consequence: '',
      intention: '',
      tags: [],
      source: 'user',
      practiceId: null,
      usefulness: null,
      difficulty: null,
      deleted: false,
      sample: false,
    };
    await addEntry(entry);
    setSaved(true);
    setTimeout(() => {
      setSaved(false);
      setNote('');
      setTiming(null);
    }, 1800);
  };

  return (
    <Screen style={{ paddingTop: 64 }}>
      <ScrollView contentContainerStyle={{ gap: space.lg, paddingBottom: space.xxl }}>
        <Label>Pause</Label>
        <Display>Stop for a moment.</Display>

        <View style={{ gap: space.sm }}>
          <Button label="Start an intention before opening an app" quiet onPress={() => router.push('/practice/intention-before-opening')} />
          <Button label="Pause after sending a message" quiet onPress={() => router.push('/practice/after-send')} />
        </View>

        <Rule />

        <View style={{ gap: space.md }}>
          <Heading>I noticed on my own</Heading>
          <Muted>Record a return you made without a prompt. Missing answers are fine.</Muted>
          <View style={styles.chips}>
            {(['before', 'during', 'after'] as const).map((t) => (
              <Chip key={t} label={`${t[0]!.toUpperCase()}${t.slice(1)} the action`} selected={timing === t} onPress={() => setTiming(t)} />
            ))}
          </View>
          <Field label="In a few words (optional)" value={note} onChangeText={setNote} placeholder="I stood up and filled my water first." />
          {saved ? (
            <Body accessibilityLiveRegion="polite" style={{ color: c.accent }}>Noted. Thank you for noticing.</Body>
          ) : (
            <Button label="Record this return" quiet onPress={saveReturn} />
          )}
        </View>

        <Rule />

        {families.map((f) => (
          <View key={f} style={{ gap: space.sm }}>
            <Label>{FAMILY_LABEL[f] ?? f}</Label>
            {reachable
              .filter((p) => p.family === f)
              .map((p) => (
                <Pressable
                  key={p.id}
                  accessibilityRole="button"
                  accessibilityLabel={`Start ${p.title}`}
                  onPress={() => router.push(`/practice/${p.id}`)}
                  style={[styles.row, { borderColor: c.line }]}
                >
                  <View style={{ flex: 1, gap: 2 }}>
                    <Body>{p.title}</Body>
                    <Muted>{p.invitation}</Muted>
                  </View>
                  <Muted>{p.durationSec > 0 ? `${Math.max(1, Math.round(p.durationSec / 60))}m` : 'Open'}</Muted>
                </Pressable>
              ))}
          </View>
        ))}
        <Muted>Dates and times here use your personal day, which runs from {formatStart(reminders.window.startMinute)}.</Muted>
      </ScrollView>
    </Screen>
  );
}

function formatStart(m: number) {
  const h = Math.floor(m / 60);
  return `${h < 10 ? `0${h}` : h}:00`;
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, borderWidth: StyleSheet.hairlineWidth * 2, borderRadius: 14, padding: space.md, minHeight: 56 },
});
