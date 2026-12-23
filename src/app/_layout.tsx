import { Stack, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SQLiteProvider } from 'expo-sqlite';
import * as Notifications from 'expo-notifications';
import React, { useEffect } from 'react';
import { Platform } from 'react-native';
import { DB_NAME, migrate } from '../data/db';
import { setHapticsEnabled } from '../components/ui';
import { useColors } from '../components/ui';
import { DARK } from '../theme';
import { cancelCues, rescheduleCues } from '../services/notifications';
import { StoreProvider, useStore } from '../state/store';

export default function RootLayout() {
  return (
    <SQLiteProvider databaseName={DB_NAME} onInit={migrate}>
      <StoreProvider>
        <AppShell />
      </StoreProvider>
    </SQLiteProvider>
  );
}

/** Side effects that depend on stored settings: cue scheduling, haptics and notification taps. */
function AppShell() {
  const { ready, reminders, profile } = useStore();
  const c = useColors();

  useEffect(() => {
    setHapticsEnabled(profile.hapticsOn);
  }, [profile.hapticsOn]);

  useEffect(() => {
    if (!ready || Platform.OS === 'web') return; // browsers cannot schedule device notifications
    // Nothing is scheduled before the introduction is finished, or after everything is deleted.
    if (profile.onboardedAt === null) void cancelCues();
    else void rescheduleCues(reminders);
  }, [ready, reminders, profile.onboardedAt]);

  useEffect(() => {
    if (Platform.OS === 'web') return; // notification taps are not available in the browser preview
    const open = (data: unknown) => {
      const d = data as { route?: string; practiceId?: string } | undefined;
      if (d?.practiceId) router.push(`/practice/${d.practiceId}`);
      else if (d?.route) router.push(d.route as never);
    };
    const sub = Notifications.addNotificationResponseReceivedListener((r) => open(r.notification.request.content.data));
    void Notifications.getLastNotificationResponseAsync().then((r) => {
      if (r) open(r.notification.request.content.data);
    });
    return () => sub.remove();
  }, []);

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
        <Stack.Screen name="settings" options={{ headerShown: true, title: 'Settings', headerTintColor: c.ink, headerStyle: { backgroundColor: c.bg }, headerShadowVisible: false }} />
        <Stack.Screen name="capture" options={{ presentation: 'modal', headerShown: true, title: 'A moment', headerTintColor: c.ink, headerStyle: { backgroundColor: c.bg }, headerShadowVisible: false }} />
        <Stack.Screen name="practice/[id]" options={{ presentation: 'fullScreenModal', animation: 'fade' }} />
        <Stack.Screen name="onboarding" options={{ animation: 'fade' }} />
      </Stack>
    </>
  );
}
