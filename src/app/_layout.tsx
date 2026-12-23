import { Stack, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { getLocales } from 'expo-localization';
import { SQLiteProvider, useSQLiteContext } from 'expo-sqlite';
import * as Notifications from 'expo-notifications';
import React, { useEffect, useRef } from 'react';
import { AppState, Platform, View } from 'react-native';
import { cueLimit } from '../domain/experiments';
import { logicalDayKey } from '../domain/time';
import { showDraftLessons } from '../domain/lessons';
import { DB_NAME, migrate } from '../data/db';
import { Body, Button, Muted, Screen, TextLink, Title, setHapticsEnabled, useColors } from '../components/ui';
import { CareSheet } from '../components/Care';
import { ConfirmProvider } from '../components/Confirm';
import { setLanguage, t } from '../i18n';
import { DARK } from '../theme';
import { cancelCues, handleCueAnswer, rescheduleCues, type CueData } from '../services/notifications';
import { lastError, noteError } from '../services/last-error';
import { setShortcuts, setWidgetLine } from '../services/device';
import { StoreProvider, useStore } from '../state/store';

export default function RootLayout() {
  return (
    <SQLiteProvider databaseName={DB_NAME} onInit={migrate}>
      <StoreProvider>
        <ConfirmProvider>
          <AppShell />
          <CareSheet />
        </ConfirmProvider>
      </StoreProvider>
    </SQLiteProvider>
  );
}

/** Pages with a plain header and a way back. */
const PAGES: Array<[string, string]> = [
  ['settings', 'Settings'],
  ['experiment', 'Experiment'],
  ['lessons', 'Lessons'],
  ['privacy', 'Privacy'],
  ['share', 'Share'],
  ['history', 'What you found'],
  ['routine', 'A sequence'],
  ['usage', 'Time in apps'],
  ['memory', 'Memory'],
  ['retreat', 'A quiet half day'],
  ['circles', 'Circles'],
  ['check', 'Check this phone'],
  ['open', 'Open on purpose'],
];

/** Side effects that depend on stored settings: cue scheduling, haptics and notification taps. */
function AppShell() {
  const db = useSQLiteContext();
  const { ready, reminders, profile, experiment, reload } = useStore();
  const c = useColors();

  useEffect(() => {
    setHapticsEnabled(profile.hapticsOn);
  }, [profile.hapticsOn]);
  showDraftLessons(profile.showDrafts);
  // Set while rendering, so every sentence below is already in the right language.
  const language = profile.language ?? (getLocales()[0]?.languageCode === 'ta' ? 'ta' : 'en');
  setLanguage(language);

  // Plan again when settings change and whenever the app comes back: a new day, a new
  // time zone or a restarted phone may have changed what should arrive.
  useEffect(() => {
    if (!ready || Platform.OS === 'web') return; // browsers cannot schedule device notifications
    const plan = () => {
      // Nothing is scheduled before the introduction is finished, or after everything is deleted.
      if (profile.onboardedAt === null) void cancelCues();
      else void rescheduleCues(db, reminders, cueLimit(experiment, logicalDayKey(new Date(), reminders.window.startMinute)));
    };
    plan();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && plan());
    return () => sub.remove();
  }, [ready, reminders, profile.onboardedAt, db, experiment, language]);

  // The home-screen widget and long-press shortcuts, where this build has them.
  useEffect(() => {
    if (!ready || profile.onboardedAt === null) return;
    setWidgetLine(t('One breath before the next thing'));
    setShortcuts([
      { id: 'moment', label: t('One breath'), link: 'return://moment' },
      { id: 'open', label: t('Open on purpose'), link: 'return://open' },
      { id: 'capture', label: t('A moment'), link: 'return://capture' },
    ]);
  }, [ready, profile.onboardedAt, language]);

  const latest = useRef(reminders);
  latest.current = reminders;
  useEffect(() => {
    if (!ready || Platform.OS === 'web') return; // notification taps are not available in the browser preview
    const handle = async (r: Notifications.NotificationResponse) => {
      const data = r.notification.request.content.data as CueData;
      const button = r.actionIdentifier === 'noticed' || r.actionIdentifier === 'later';
      await handleCueAnswer(db, latest.current, r.actionIdentifier, data);
      await reload();
      if (button) return;
      if (data.practiceId) router.push(`/practice/${data.practiceId}`);
      else if (data.route) router.push(data.route as never);
    };
    const sub = Notifications.addNotificationResponseReceivedListener((r) => void handle(r));
    // A tap that started the app is reported once here, then cleared so it is not handled again.
    void Notifications.getLastNotificationResponseAsync().then(async (r) => {
      if (!r) return;
      await Notifications.clearLastNotificationResponseAsync();
      await handle(r);
    });
    return () => sub.remove();
  }, [ready, db, reload]);

  const header = { headerShown: true, headerTintColor: c.ink, headerStyle: { backgroundColor: c.bg }, headerShadowVisible: false, headerLeft: Back };
  return (
    <>
      <StatusBar style={c.bg === DARK.bg ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: c.bg },
          animation: 'fade_from_bottom',
        }}
      >
        {PAGES.map(([name, title]) => <Stack.Screen key={name} name={name} options={{ ...header, title: t(title) }} />)}
        <Stack.Screen name="capture" options={{ ...header, presentation: 'modal', title: t('A moment') }} />
        <Stack.Screen name="practice/[id]" options={{ presentation: 'fullScreenModal', animation: 'fade' }} />
        <Stack.Screen name="onboarding" options={{ animation: 'fade' }} />
      </Stack>
    </>
  );
}

/** Shown when a screen fails. The data is safe in the database, so trying again is enough. */
export function ErrorBoundary({ error, retry }: { error: Error; retry: () => Promise<void> }) {
  noteError(error);
  return (
    <Screen style={{ justifyContent: 'center', gap: 16 }}>
      <Title>This screen did not open</Title>
      <Body>What you wrote is safe. Try again, and if it keeps happening, tell me from Settings.</Body>
      <Muted raw>{lastError()}</Muted>
      <Button label="Try again" onPress={() => void retry()} />
    </Screen>
  );
}

function Back() {
  return (
    <View style={{ paddingHorizontal: 16, alignSelf: 'center' }}>
      <TextLink label="Close" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
    </View>
  );
}
