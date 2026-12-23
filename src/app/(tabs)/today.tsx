import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Body, Button, Display, Heading, Label, Lamp, Muted, Rule, Screen, TextLink, useColors } from '../../components/ui';
import { useNow } from '../../components/useNow';
import { ExperimentCard } from '../../components/ExperimentCard';
import { RevisitCard } from '../../components/RevisitCard';
import { NewVersion } from '../../components/NewVersion';
import { ResumeCard } from '../../components/ResumeCard';
import { EveningCard } from '../../components/EveningCard';
import { fewer, shouldOfferFewer } from '../../domain/cues';
import { isEvening } from '../../domain/time';
import { t } from '../../i18n';
import { lessonFor } from '../../domain/lessons';
import { chooseToday } from '../../domain/today';
import { explainSources } from '../../domain/companion';
import { derivePatterns } from '../../domain/patterns';
import { isTestVersion } from '../../services/versions';
import { useStore } from '../../state/store';
import { space } from '../../theme';

/**
 * Today: one experiment, a short reason that points at something the person wrote,
 * and a way to change it. No dashboard, no streak.
 */
export default function Today() {
  const { profile, entries, decisions, sessions, reminders, cues, experiment, saveReminders, ready } = useStore();
  const c = useColors();
  const [skipped, setSkipped] = useState<string | null>(null);
  const [showWhy, setShowWhy] = useState(false);

  const recent = useMemo(() => sessions.slice(0, 3).map((s) => s.practiceId), [sessions]);
  const choice = useMemo(
    () => chooseToday({ profile, entries, decisions, recentPracticeIds: recent, skippedPracticeId: skipped, lastSession: sessions[0] ?? null }),
    [profile, entries, decisions, recent, skipped, sessions],
  );

  const lesson = lessonFor(choice.practice.id, choice.practice.lessonId);
  const now = useNow();
  const hour = now.getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const patterns = derivePatterns(entries, decisions);
  const basis = choice.fromPatternKey ? patterns.find((p) => p.key === choice.fromPatternKey) : undefined;

  if (!ready) return null;

  return (
    <Screen style={{ paddingTop: 64 }}>
      <ScrollView contentContainerStyle={{ gap: space.lg, paddingBottom: space.xxl }}>
        <View style={styles.head}>
          <Lamp size={10} />
          <Label>{greeting}</Label>
        </View>

        <Display raw>{profile.focusText ? trimTo(profile.focusText, 80) : t('What are you noticing today?')}</Display>

        <NewVersion />
        <ResumeCard />
        <ExperimentCard />
        {shouldOfferFewer(cues, reminders, now.getTime()) ? (
          <View style={{ gap: space.sm }}>
            <Body>The last five cues passed without an answer. That is fine. Would fewer be better?</Body>
            <View style={{ flexDirection: 'row', gap: space.lg }}>
              <TextLink label="Send me fewer" onPress={() => void saveReminders(fewer(reminders))} />
              <TextLink label="Choose the times myself" onPress={() => router.push('/settings')} />
            </View>
          </View>
        ) : null}

        {isEvening(now, reminders.window) ? <EveningCard now={now} /> : null}
        <RevisitCard now={now} />

        <View style={[styles.block, { borderColor: c.line }]}>
          <Label>{experiment ? 'Or, if you like' : 'Today’s practice'}</Label>
          <Heading style={{ fontSize: 22, lineHeight: 28 }}>{choice.practice.title}</Heading>
          <Body style={{ color: c.muted }}>{choice.practice.invitation}</Body>
          <Muted>
            {choice.practice.durationSec > 0 ? `${t('About {n} min', { n: Math.max(1, Math.round(choice.practice.durationSec / 60)) })} · ` : ''}
            {choice.reason}
          </Muted>
          <View style={{ gap: space.sm, marginTop: space.sm }}>
            <Button label="Start" quiet={experiment !== null} onPress={() => router.push(`/practice/${choice.practice.id}`)} />
            <View style={styles.row}>
              <Pressable accessibilityRole="button" accessibilityLabel={t('Different one')} onPress={() => setSkipped(choice.practice.id)} hitSlop={10}>
                <Muted style={{ color: c.accent }}>Different one</Muted>
              </Pressable>
              {basis ? (
                <Pressable accessibilityRole="button" accessibilityLabel={t('Why this?')} onPress={() => setShowWhy((v) => !v)} hitSlop={10}>
                  <Muted style={{ color: c.accent }}>{showWhy ? 'Hide why' : 'Why this?'}</Muted>
                </Pressable>
              ) : null}
            </View>
            {lesson ? <TextLink label={t('A short lesson: {title}', { title: t(lesson.title) })} onPress={() => router.push(`/lessons?id=${lesson.id}`)} /> : null}
            {showWhy && basis ? (
              <View style={{ gap: space.xs }}>
                <Body style={{ fontSize: 15 }}>{basis.sentence}</Body>
                {explainSources([basis.key], patterns).map((s) => (
                  <Muted key={s.id}>{s.detail}</Muted>
                ))}
              </View>
            ) : null}
          </View>
        </View>

        {choice.alternatives.length > 0 ? (
          <View style={{ gap: space.sm }}>
            <Label>Or try</Label>
            {choice.alternatives.map((p) => (
              <Pressable
                key={p.id}
                accessibilityRole="button"
                accessibilityLabel={`${t('Start')}: ${t(p.title)}`}
                onPress={() => router.push(`/practice/${p.id}`)}
                style={[styles.alt, { borderColor: c.line }]}
              >
                <Body>{p.title}</Body>
                <Muted raw>{t(p.area)}{p.durationSec > 0 ? ` · ${t('{n} min', { n: Math.max(1, Math.round(p.durationSec / 60)) })}` : ''}</Muted>
              </Pressable>
            ))}
          </View>
        ) : null}

        <Rule />
        {isTestVersion ? <TextLink label="Check this phone" onPress={() => router.push('/check')} /> : null}
        {experiment ? null : <TextLink label="Try something over several days" onPress={() => router.push('/experiment')} />}
        <TextLink label="What you have done and found" onPress={() => router.push('/history')} />
        <Pressable accessibilityRole="button" accessibilityLabel={t('Ask the guide something')} onPress={() => router.push('/(tabs)/guide')} style={{ paddingVertical: space.sm }}>
          <Body style={{ color: c.accent }}>Ask the guide something →</Body>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={t('Settings, privacy and your data')} onPress={() => router.push('/settings')} style={{ paddingVertical: space.sm }}>
          <Muted>Settings, privacy and your data</Muted>
        </Pressable>
      </ScrollView>
    </Screen>
  );
}

function trimTo(s: string, n: number): string {
  const first = /^.+?[.!?](?=\s|$)/.exec(s)?.[0] ?? s;
  if (first.length <= n) return first;
  const cut = s.slice(0, n);
  return `${cut.slice(0, cut.lastIndexOf(' ') > 20 ? cut.lastIndexOf(' ') : n)}…`;
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  block: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: space.lg, gap: space.sm },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  alt: { borderWidth: StyleSheet.hairlineWidth * 2, borderRadius: 14, padding: space.md, gap: 2, minHeight: 56 },
});

