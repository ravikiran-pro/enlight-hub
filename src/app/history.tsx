import { router } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Body, Button, Heading, Label, Muted, Screen, Section, TextLink, Title, useColors } from '../components/ui';
import { discoveries, practiceCounts } from '../domain/history';
import { getPractice } from '../domain/practices';
import { formatDay, logicalDayKey } from '../domain/time';
import { t } from '../i18n';
import { useStore } from '../state/store';
import { space } from '../theme';

const ANSWER = { same: 'Still like that', changed: 'It has changed', later: 'Not now' } as const;

/** What the person has done and what they found. There are no streaks, goals or empty days here. */
export default function History() {
  const { sessions, revisits, reminders, saveSession, experiments } = useStore();
  const c = useColors();
  const [all, setAll] = useState(false);
  const found = discoveries(sessions);
  const counts = practiceCounts(sessions);
  const day = (at: number) => formatDay(logicalDayKey(new Date(at), reminders.window.startMinute));
  const again = new Map(revisits.map((r) => [r.targetId, r]));

  return (
    <Screen style={{ paddingTop: 12 }}>
      <ScrollView contentContainerStyle={{ gap: space.xl, paddingBottom: space.xxl }}>
        <Title>What you have done and found</Title>
        {counts.length === 0 ? (
          <View style={{ gap: space.md }}>
            <Body>Nothing here yet. Whatever you write after a practice will collect here.</Body>
            <Button label="Try a practice" onPress={() => router.replace('/(tabs)/pause')} />
          </View>
        ) : null}

        {found.length > 0 ? (
          <Section title="Found">
            {(all ? found : found.slice(0, 8)).map((d) => {
              const s = sessions.find((x) => x.id === d.id);
              const r = again.get(d.id);
              return (
                <View key={d.id} style={[styles.item, { borderColor: c.line }]}>
                  <View style={{ flex: 1, gap: 2 }}>
                    {d.text ? <Body raw>{d.text}</Body> : null}
                    <Muted raw>{day(d.at)} · {t(getPractice(d.practiceId ?? '')?.title ?? '')}</Muted>
                    {r && r.answer !== 'later' ? <Muted raw>{day(r.createdAt)}: {r.note || t(ANSWER[r.answer])}</Muted> : null}
                  </View>
                  <Pressable accessibilityRole="switch" accessibilityState={{ checked: d.star }} accessibilityLabel={t('Private star')} onPress={() => s && void saveSession({ ...s, star: !s.star })} style={styles.star}>
                    <Heading raw style={{ color: d.star ? c.accent : c.muted }}>{d.star ? '★' : '☆'}</Heading>
                  </Pressable>
                </View>
              );
            })}
            {found.length > 8 ? <TextLink label={all ? 'Show fewer' : 'Show all'} onPress={() => setAll(!all)} /> : null}
          </Section>
        ) : null}

        {counts.length > 0 ? (
          <Section title="Practices">
            {counts.map((p) => (
              <Pressable key={p.practiceId} accessibilityRole="button" onPress={() => router.push(`/practice/${p.practiceId}`)} style={[styles.item, { borderColor: c.line }]}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Body>{getPractice(p.practiceId)?.title ?? p.practiceId}</Body>
                  <Muted raw>{t('Times: {n}', { n: p.times })}{p.minutes > 0 ? ` · ${t('{n} min', { n: p.minutes })}` : ''} · {t('last on {day}', { day: day(p.lastAt) })}</Muted>
                </View>
              </Pressable>
            ))}
            <Muted>These are only counts. There is no target, and a gap means nothing.</Muted>
          </Section>
        ) : null}
        {experiments.length > 0 ? <TextLink label="Open my experiments" onPress={() => router.push('/experiment')} /> : null}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  item: { flexDirection: 'row', alignItems: 'center', gap: space.sm, borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: space.sm },
  star: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
});
