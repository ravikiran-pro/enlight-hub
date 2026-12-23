import { router } from 'expo-router';
import React from 'react';
import { ScrollView } from 'react-native';
import { Body, Button, Muted, Screen, Section, Title } from '../components/ui';
import { space } from '../theme';

/** What is stored, what can leave the phone, and how to remove it. */
export default function Privacy() {
  return (
    <Screen style={{ paddingTop: 12 }}>
      <ScrollView contentContainerStyle={{ gap: space.xl, paddingBottom: space.xxl }}>
        <Title>What you write stays with you</Title>
        <Section title="On this phone">
          <Body>Your moments, practices, answers, patterns, voice notes and settings are kept in a private file that belongs to this app. Other apps cannot open it.</Body>
          <Body>There is no account, no advertising and no tracking. Return does not count what you do and does not report crashes by itself.</Body>
          <Muted>The file is not locked with a separate password. Someone who can unlock your phone can open the app.</Muted>
        </Section>
        <Section title="What can leave it">
          <Body>Only what you send yourself: an export, a summary or a problem report. You see all of it before it goes, and you choose who gets it.</Body>
          <Body>AI replies are off until you turn them on. When they are on, you see the exact text before each question is sent. You can turn them off again at any time.</Body>
          <Body>Circles are optional. If you join one, it receives the name you choose, a set phrase and the number you agree to share. Nothing you write in the app is included.</Body>
        </Section>
        <Section title="Permissions">
          <Body>Notifications, for reminders. The microphone, only while you record a voice note. Phone usage, only if you turn it on. Everything else works without them.</Body>
        </Section>
        <Section title="Keeping and deleting">
          <Body>Things stay until you delete them. Deleting a moment also removes it from patterns and from guide replies that used it. “Delete everything” clears the app completely.</Body>
          <Body>If you remove the app, its data goes too, unless your phone makes its own backups. Export first if you want to keep a copy.</Body>
        </Section>
        <Button label="Open my data settings" quiet onPress={() => (router.canGoBack() ? router.back() : router.replace('/settings'))} />
      </ScrollView>
    </Screen>
  );
}
