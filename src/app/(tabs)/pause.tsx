import { router } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Body, Button, Chip, Display, Field, Heading, Label, Muted, Rule, Screen, TextLink, Title, useColors } from '../../components/ui';
import { ResumeCard } from '../../components/ResumeCard';
import { PRACTICES, getPractice } from '../../domain/practices';
import { totalMinutes } from '../../domain/routines';
import { SITUATIONS } from '../../domain/situations';
import { t } from '../../i18n';
import { logicalDayKey } from '../../domain/time';
import { newEntry } from '../../domain/entry';
import { useStore } from '../../state/store';
import { space } from '../../theme';

const WHEN = { before: 'Before the action', during: 'During the action', after: 'After the action' } as const;

/**
 * Pause: start an interactive practice, or record a return you made on your own.
 * Practices are arranged by what is happening. The full library is one tap away.
 */
export default function Pause() {
  const c = useColors();
  const { reminders, addEntry, routines, retreat } = useStore();
  const [timing, setTiming] = useState<'before' | 'during' | 'after' | null>(null);
  const [note, setNote] = useState('');
  const [saved, setSaved] = useState(false);

  const [open, setOpen] = useState<string | null>(null);

  const saveReturn = async () => {
    const now = Date.now();
    const entry = newEntry({
      id: `ret-${now}`,
      kind: 'return',
      createdAt: now,
      dayKey: logicalDayKey(new Date(now), reminders.window.startMinute),
      noticedWhen: timing,
      prompted: false,
      action: note.trim(),
    });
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

        <ResumeCard />
        <View>
          <Label>What is happening right now?</Label>
          {SITUATIONS.map((sit) => (
            <View key={sit.id} style={{ borderBottomWidth: StyleSheet.hairlineWidth, borderColor: c.line }}>
              <Pressable accessibilityRole="button" accessibilityState={{ expanded: open === sit.id }} onPress={() => setOpen(open === sit.id ? null : sit.id)} style={styles.situation}>
                <Title style={{ flex: 1, fontSize: 21 }}>{sit.title}</Title>
                <Heading raw style={{ color: c.muted }}>{open === sit.id ? '−' : '+'}</Heading>
              </Pressable>
              {open === sit.id ? <View style={{ gap: space.sm, paddingBottom: space.md }}>{sit.practiceIds.map((id) => <PracticeRow key={id} id={id} />)}</View> : null}
            </View>
          ))}
        </View>
        <TextLink label="Open an app on purpose" onPress={() => router.push('/open')} />
        <TextLink label={open === 'all' ? 'Hide the full library' : 'See the full library'} onPress={() => setOpen(open === 'all' ? null : 'all')} />
        {open === 'all' ? <View style={{ gap: space.sm }}>{PRACTICES.map((p) => <PracticeRow key={p.id} id={p.id} />)}</View> : null}
        <Rule />

        <View style={{ gap: space.sm }}>
          <Heading>My sequences</Heading>
          {routines.length === 0 ? <Muted>Put a few practices in a row, for a morning, a break or the end of the day.</Muted> : null}
          {routines.map((r) => (
            <View key={r.id} style={[styles.row, { borderColor: c.line }]}>
              <Pressable accessibilityRole="button" accessibilityLabel={t('Start {title}', { title: r.name })} disabled={r.steps.length === 0} onPress={() => router.push(`/practice/${r.steps[0]!.practiceId}?routine=${r.id}&step=0`)} style={{ flex: 1, gap: 2 }}>
                <Body raw>{r.name}</Body>
                <Muted raw>{r.steps.map((s) => t(getPractice(s.practiceId)?.title ?? '')).join(' → ')}</Muted>
                <Muted raw>{t('About {n} min', { n: totalMinutes(r) })}</Muted>
              </Pressable>
              <TextLink label="Change" onPress={() => router.push(`/routine?id=${r.id}`)} />
            </View>
          ))}
          <TextLink label="Make a sequence" onPress={() => router.push('/routine')} />
          <TextLink label={retreat ? 'Go back to your quiet half day' : 'A quiet half day'} onPress={() => router.push('/retreat')} />
          <TextLink label="Practise alongside others" onPress={() => router.push('/circles')} />
        </View>
        <Rule />

        <View style={{ gap: space.md }}>
          <Heading>I noticed on my own</Heading>
          <Muted>Record a return you made without a prompt. Missing answers are fine.</Muted>
          <View style={styles.chips}>
            {(['before', 'during', 'after'] as const).map((w) => (
              <Chip key={w} label={WHEN[w]} selected={timing === w} onPress={() => setTiming(w)} />
            ))}
          </View>
          <Field label="In a few words (optional)" value={note} onChangeText={setNote} placeholder="I stood up and filled my water first." />
          {saved ? (
            <Body accessibilityLiveRegion="polite" style={{ color: c.accent }}>Noted. Thank you for noticing.</Body>
          ) : (
            <Button label="Record this return" quiet onPress={saveReturn} />
          )}
        </View>

      </ScrollView>
    </Screen>
  );
}

function PracticeRow({ id }: { id: string }) {
  const c = useColors();
  const p = getPractice(id);
  if (!p) return null;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={t('Start {title}', { title: t(p.title) })} onPress={() => router.push(`/practice/${p.id}`)} style={[styles.row, { borderColor: c.line }]}>
      <View style={{ flex: 1, gap: 2 }}>
        <Body>{p.title}</Body>
        <Muted>{p.invitation}</Muted>
      </View>
      <Muted raw>{p.durationSec > 0 && p.kind !== 'write' ? (p.durationSec < 60 ? t('{n} sec', { n: p.durationSec }) : t('{n} min', { n: Math.round(p.durationSec / 60) })) : ''}</Muted>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  situation: { flexDirection: 'row', alignItems: 'center', minHeight: 60, gap: space.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, borderWidth: StyleSheet.hairlineWidth * 2, borderRadius: 14, padding: space.md, minHeight: 56 },
});
