import { router } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { AppState, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { Body, Button, Label, Muted, Rule, Screen, Section, TextLink, Title, useColors } from '../components/ui';
import { useNow } from '../components/useNow';
import { formatDay, formatMinute, logicalDayKey, minutesIntoDay } from '../domain/time';
import { perHour, shortVisits, totals, type AppUse } from '../domain/usage';
import { t } from '../i18n';
import { hasDevicePart, openUsageSettings, usageAllowed, usageBetween } from '../services/device';
import { useStore } from '../state/store';
import { space } from '../theme';

/** Time in apps, beside what the person meant to do. Off until they turn it on. */
export default function Usage() {
  const { consent, saveConsent, reminders, usage, saveUsage, clearUsage } = useStore();
  const now = useNow();
  const { startMinute } = reminders.window;
  const today = logicalDayKey(now, startMinute);
  const [allowed, setAllowed] = useState(usageAllowed);
  const [uses, setUses] = useState<AppUse[] | null>(null);
  const on = consent.phoneUsage && allowed;

  const load = useCallback(async () => {
    const ok = usageAllowed();
    setAllowed(ok);
    if (!ok || !consent.phoneUsage) return;
    const at = new Date();
    const list = await usageBetween(at.getTime() - minutesIntoDay(at, startMinute) * 60_000, at.getTime());
    setUses(list);
    await saveUsage(totals(list, logicalDayKey(at, startMinute)));
  }, [consent.phoneUsage, startMinute, saveUsage]);
  // The permission is given in system settings, so look again whenever the app comes back.
  useEffect(() => {
    void load();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && void load());
    return () => sub.remove();
  }, [consent.phoneUsage, startMinute]); // eslint-disable-line react-hooks/exhaustive-deps

  const list = totals(uses ?? [], today);
  const from = now.getTime() - minutesIntoDay(now, startMinute) * 60_000;
  const often = shortVisits(uses ?? []);
  const earlier = [...new Set(usage.map((u) => u.dayKey))].filter((d) => d !== today).slice(0, 7);

  return (
    <Screen style={{ paddingTop: 12 }}>
      <ScrollView contentContainerStyle={{ gap: space.lg, paddingBottom: space.xxl }}>
        <Title>Time in apps</Title>
        {!hasDevicePart() ? (
          <>
            <Body>{Platform.OS === 'ios' ? 'An iPhone does not let apps read this. You can look it up under Screen Time and write down one number.' : 'This version of the app cannot read it. You can write down one number yourself.'}</Body>
            <Button label="Write it down myself" onPress={() => router.replace('/capture?kind=screen_time')} />
          </>
        ) : !on ? (
          <>
            <Body>Android can tell this app which apps were open and for how long. It never sees what you do inside them.</Body>
            <Body>Only a total for each app and day is kept, on this phone. It is never sent anywhere, and the guide does not see it.</Body>
            {!consent.phoneUsage ? <Button label="Turn it on" onPress={() => void saveConsent({ ...consent, phoneUsage: true })} /> : (
              <>
                <Body>Now allow it in Android: find Return in the list and switch it on. Then come back here.</Body>
                <Button label="Open Android settings" onPress={openUsageSettings} />
              </>
            )}
            <TextLink label="Write it down myself" onPress={() => router.replace('/capture?kind=screen_time')} />
          </>
        ) : (
          <>
            <Section title="Today">
              {uses === null ? <Muted>One moment…</Muted> : list.length === 0 ? <Muted>Nothing to show yet today.</Muted> : (
                <>
                  <Strip values={perHour(uses, from, Math.ceil(reminders.window.lengthMinute / 60))} start={startMinute} />
                  {list.slice(0, 8).map((u) => <Line key={u.app} label={u.label} minutes={u.minutes} opens={u.opens} />)}
                </>
              )}
              {often ? <Body raw>{t('You opened {app} {n} times for less than a minute. Do you remember what for?', { app: often.label, n: often.times })}</Body> : null}
              <Button label="Write about one of these" quiet onPress={() => router.push('/capture')} />
            </Section>
            {earlier.length > 0 ? (
              <Section title="Earlier">
                {earlier.map((d) => {
                  const rows = usage.filter((u) => u.dayKey === d).sort((a, b) => b.minutes - a.minutes).slice(0, 3);
                  return <Muted raw key={d}>{formatDay(d, today)}: {rows.map((u) => `${u.label} ${t('{n} min', { n: u.minutes })}`).join(', ')}</Muted>;
                })}
              </Section>
            ) : null}
            <Rule />
            <Muted>These numbers say how long, not why. A long call with a friend and an hour of scrolling look the same here. They are never used in your map.</Muted>
            <TextLink danger label="Turn it off and delete these totals" onPress={async () => { await clearUsage(); await saveConsent({ ...consent, phoneUsage: false }); setUses(null); }} />
          </>
        )}
      </ScrollView>
    </Screen>
  );
}

function Line({ label, minutes, opens }: { label: string; minutes: number; opens: number }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.md }}>
      <Body raw style={{ flex: 1 }}>{label}</Body>
      <Muted raw>{t('{n} min', { n: minutes })} · {t('opened {n} times', { n: opens })}</Muted>
    </View>
  );
}

function Strip({ values, start }: { values: number[]; start: number }) {
  const c = useColors();
  return (
    <View accessible accessibilityLabel={values.map((v, i) => (v > 0 ? `${formatMinute(start + i * 60)}: ${t('{n} min', { n: v })}` : '')).filter(Boolean).join(', ')} style={{ gap: 4 }}>
      <View style={styles.strip}>{values.map((v, i) => <View key={i} style={{ flex: 1, height: Math.max(2, (Math.min(v, 60) / 60) * 64), borderRadius: 3, backgroundColor: v > 0 ? c.accent : c.line }} />)}</View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Label raw>{formatMinute(start)}</Label>
        <Label raw>{formatMinute(start + values.length * 60)}</Label>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({ strip: { height: 64, flexDirection: 'row', alignItems: 'flex-end', gap: 3 } });
