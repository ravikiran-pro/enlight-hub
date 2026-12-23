import { router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Body, Button, Label, Muted, Screen, TextLink, Title, useColors } from '../components/ui';
import { isApproved, visibleLessons } from '../domain/lessons';
import { getPractice } from '../domain/practices';
import type { Lesson } from '../domain/types';
import { t } from '../i18n';
import { space } from '../theme';

const GROUPS: Array<{ attribution: Lesson['attribution']; title: string }> = [
  { attribution: 'Return', title: 'In plain words' },
  { attribution: 'Ouspensky', title: 'Ouspensky: remembering yourself on purpose' },
  { attribution: 'Krishnamurti', title: 'Krishnamurti: looking without effort' },
];

/** Every lesson the app may use, with its source, another view and its limits. */
export default function Lessons() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const c = useColors();
  const [open, setOpen] = useState<string | null>(id ?? null);
  const lessons = visibleLessons();
  const single = id ? lessons.find((l) => l.id === id) : undefined;

  if (single) {
    return (
      <Screen style={{ paddingTop: 12 }}>
        <ScrollView contentContainerStyle={{ gap: space.lg, paddingBottom: space.xxl }}>
          <Title style={{ fontSize: 30, lineHeight: 38 }}>{single.title}</Title>
          <Detail lesson={single} />
          <TextLink label="See all lessons" onPress={() => router.replace('/lessons')} />
        </ScrollView>
      </Screen>
    );
  }
  return (
    <Screen style={{ paddingTop: 12 }}>
      <ScrollView contentContainerStyle={{ gap: space.lg, paddingBottom: space.xxl }}>
        {GROUPS.map((g) => {
          const mine = lessons.filter((l) => l.attribution === g.attribution);
          if (mine.length === 0) return null;
          return (
            <View key={g.attribution}>
              <Label>{g.title}</Label>
              {mine.map((l) => (
                <View key={l.id} style={{ borderBottomWidth: StyleSheet.hairlineWidth, borderColor: c.line, paddingVertical: space.sm, gap: space.md }}>
                  <Pressable accessibilityRole="button" accessibilityState={{ expanded: open === l.id }} onPress={() => setOpen(open === l.id ? null : l.id)} style={{ minHeight: 48, justifyContent: 'center' }}>
                    <Title style={{ fontSize: 20, lineHeight: 26 }}>{l.title}</Title>
                  </Pressable>
                  {open === l.id ? <Detail lesson={l} /> : null}
                </View>
              ))}
            </View>
          );
        })}
      </ScrollView>
    </Screen>
  );
}

function Detail({ lesson }: { lesson: Lesson }) {
  const c = useColors();
  const practice = getPractice(lesson.practiceIds[0] ?? '');
  return (
    <View style={{ gap: space.md }}>
      {isApproved(lesson) ? null : <Body style={{ color: c.danger }}>Draft. Waiting for approval, and hidden from everyone else.</Body>}
      <Body style={{ fontSize: 18, lineHeight: 28 }}>{lesson.body}</Body>
      {lesson.contraryView ? <Part title="Another view" text={lesson.contraryView} /> : null}
      {lesson.limits ? <Part title="What it does not say" text={lesson.limits} /> : null}
      {lesson.sourceUrl ? (
        <View style={{ gap: 2 }}>
          <Label>Source</Label>
          <Muted raw>{t('Our paraphrase of {name}, not a quotation.', { name: lesson.attribution })}</Muted>
          {lesson.sourceNote ? <Muted raw>{lesson.sourceNote}</Muted> : null}
          <TextLink label="Read the source" onPress={() => void Linking.openURL(lesson.sourceUrl!)} />
        </View>
      ) : null}
      {practice ? <Button label={practice.title} quiet onPress={() => router.push(`/practice/${practice.id}`)} /> : null}
    </View>
  );
}

function Part({ title, text }: { title: string; text: string }) {
  return (
    <View style={{ gap: 2 }}>
      <Label>{title}</Label>
      <Body>{text}</Body>
    </View>
  );
}
