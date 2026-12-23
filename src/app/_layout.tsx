import { Stack, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SQLiteProvider, useSQLiteContext } from 'expo-sqlite';
import * as Notifications from 'expo-notifications';
import React, { useEffect, useRef } from 'react';
import { AppState, Platform, View } from 'react-native';
import { cueLimit } from '../domain/experiments';
import { logicalDayKey } from '../domain/time';
import { showDraftLessons } from '../domain/lessons';
import { DB_NAME, migrate } from '../data/db';
import { setHapticsEnabled } from '../components/ui';
import { useColors } from '../components/ui';
import { ConfirmProvider } from '../components/Confirm';
import { TextLink } from '../components/ui';
import { t } from '../i18n';
import { DARK } from '../theme';
import { cancelCues, handleCueAnswer, rescheduleCues, type CueData } from '../services/notifications';
import { StoreProvider, useStore } from '../state/store';

export default function RootLayout() {
  return (
    <SQLiteProvider databaseName={DB_NAME} onInit={migrate}>
      <StoreProvider>
        <ConfirmProvider>
          <AppShell />
        </ConfirmProvider>
      </StoreProvider>
    </SQLiteProvider>
  );
}

/** Side effects that depend on stored settings: cue scheduling, haptics and notification taps. */
function AppShell() {
  const db = useSQLiteContext();
  const { ready, reminders, profile, experiment, reload } = useStore();
  const c = useColors();

  useEffect(() => {
    setHapticsEnabled(profile.hapticsOn);
  }, [profile.hapticsOn]);
  showDraftLessons(profile.showDrafts);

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
  }, [ready, reminders, profile.onboardedAt, db, experiment]);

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
        <Stack.Screen name="settings" options={{ headerShown: true, title: t('Settings'), headerTintColor: c.ink, headerStyle: { backgroundColor: c.bg }, headerShadowVisible: false, headerLeft: Back }} />
        <Stack.Screen name="experiment" options={{ headerShown: true, title: t('Experiment'), headerTintColor: c.ink, headerStyle: { backgroundColor: c.bg }, headerShadowVisible: false, headerLeft: Back }} />
        <Stack.Screen name="lessons" options={{ headerShown: true, title: t('Lessons'), headerTintColor: c.ink, headerStyle: { backgroundColor: c.bg }, headerShadowVisible: false, headerLeft: Back }} />
        <Stack.Screen name="capture" options={{ presentation: 'modal', headerShown: true, title: t('A moment'), headerTintColor: c.ink, headerStyle: { backgroundColor: c.bg }, headerShadowVisible: false, headerLeft: Back }} />
        <Stack.Screen name="practice/[id]" options={{ presentation: 'fullScreenModal', animation: 'fade' }} />
        <Stack.Screen name="onboarding" options={{ animation: 'fade' }} />
      </Stack>
    </>
  );
}

function Back() {
  return (
    <View style={{ paddingHorizontal: 16, alignSelf: 'center' }}>
      <TextLink label="Close" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
    </View>
  );
}
