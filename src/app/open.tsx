import { router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { AppState, Linking, ScrollView, View } from 'react-native';
import { Body, Button, Choice, Field, Muted, Screen, TextLink, Title } from '../components/ui';
import { LENGTHS, TARGETS, closePurpose, purposeEntry, type Outcome } from '../domain/purpose';
import { logicalDayKey } from '../domain/time';
import { t } from '../i18n';
import { cancelEnd, scheduleEnd } from '../services/notifications';
import { useStore } from '../state/store';
import { space } from '../theme';

/** Say what an app is for, then open it. Coming back, one question about how it went. */
export default function OpenOnPurpose() {
  const { back } = useLocalSearchParams<{ back?: string }>();
  const { entries, addEntry, updateEntry, reminders, ready } = useStore();
  const [target, setTarget] = useState<string | null>(null);
  const [other, setOther] = useState('');
  const [reason, setReason] = useState('');
  const [minutes, setMinutes] = useState('5');
  const [waiting, setWaiting] = useState<string | null>(back ?? null);
  const [returned, setReturned] = useState(Boolean(back));
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    if (!waiting) return;
    let left = false;
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') left = true;
      else if (left) setReturned(true);
    });
    return () => sub.remove();
  }, [waiting]);

  if (!ready) return null;
  const chosen = TARGETS.find((x) => x.id === target);
  const app = chosen ? (chosen.link ? chosen.label : other.trim()) : '';
  const entry = entries.find((e) => e.id === waiting);

  const go = async () => {
    const now = Date.now();
    const id = `o-${now}`;
    await addEntry(purposeEntry({ id, now, dayKey: logicalDayKey(new Date(now), reminders.window.startMinute), app, reason, minutes: Number(minutes) }));
    setWaiting(id);
    await scheduleEnd(id, t('The time you chose for {app} is over', { app }), Number(minutes) * 60, { route: `/open?back=${id}`, bell: true });
    if (chosen?.link) await Linking.openURL(chosen.link).catch(() => setMissing(true));
    else setMissing(true);
  };

  const answer = async (outcome: Outcome) => {
    if (entry) {
      void cancelEnd(entry.id);
      await updateEntry(closePurpose(entry, outcome));
    }
    if (router.canGoBack()) router.back();
    else router.replace('/(tabs)/today');
  };

  if (entry) {
    return (
      <Screen style={{ paddingTop: 12 }}>
        <ScrollView contentContainerStyle={{ gap: space.lg, paddingBottom: space.xxl }}>
          <Title>{returned ? 'Did you do what you came for?' : 'Go ahead'}</Title>
          <Body raw>{entry.intention}</Body>
          {missing && !returned ? <Muted>Open the app yourself now. I will remind you when the time you chose is over.</Muted> : null}
          <Button label="Yes, and now I’m back" quiet={!returned} onPress={() => void answer('done')} />
          <Button label="I stayed longer than I meant to" quiet onPress={() => void answer('longer')} />
          <Button label="I decided not to open it" quiet onPress={() => void answer('left')} />
        </ScrollView>
      </Screen>
    );
  }

  return (
    <Screen style={{ paddingTop: 12 }}>
      <ScrollView contentContainerStyle={{ gap: space.lg, paddingBottom: space.xxl }} keyboardShouldPersistTaps="handled">
        <Title>What are you opening, and what for?</Title>
        <Choice options={TARGETS} value={target} onChange={setTarget} />
        {chosen && !chosen.link ? <Field label="Which app?" value={other} onChangeText={setOther} placeholder="News, a game, mail…" multiline={false} /> : null}
        <Field label="What for?" value={reason} onChangeText={setReason} placeholder="Answer Priya about Saturday" />
        <View style={{ gap: space.sm }}>
          <Muted>For how long?</Muted>
          <Choice options={LENGTHS.map((n) => ({ id: String(n), label: t('{n} min', { n }) }))} value={minutes} onChange={(m) => setMinutes(m ?? '5')} />
        </View>
        <Button label="Open it" disabled={!app || !reason.trim()} onPress={() => void go()} />
        <TextLink label="I don’t need it after all" onPress={() => router.back()} />
      </ScrollView>
    </Screen>
  );
}
