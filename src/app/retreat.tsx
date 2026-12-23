import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useConfirm } from '../components/Confirm';
import { formatClock } from '../components/timer';
import { Body, Button, Choice, Display, Field, Heading, Label, Lamp, Muted, Screen, TextLink, Title } from '../components/ui';
import { newEntry } from '../domain/entry';
import { BLOCK_TEXT, RETREATS, changes, placeAt, totalOf, type Retreat } from '../domain/retreat';
import { formatMinute, logicalDayKey, minuteOfDay } from '../domain/time';
import { t } from '../i18n';
import { cancelEnd, scheduleEnd } from '../services/notifications';
import { useStore } from '../state/store';
import { space } from '../theme';

const endId = (r: Retreat, i: number) => `retreat-${r.startedAt}-${i}`;

/** A quiet half day, offline. The phone only says when one part ends and the next begins. */
export default function RetreatScreen() {
  const { retreat, ready } = useStore();
  if (!ready) return null;
  return (
    <Screen style={{ paddingTop: 12 }}>
      <ScrollView contentContainerStyle={{ gap: space.lg, paddingBottom: space.xxl }} keyboardShouldPersistTaps="handled">
        {retreat ? <Running retreat={retreat} /> : <Start />}
      </ScrollView>
    </Screen>
  );
}

function Start() {
  const { saveRetreat } = useStore();
  const [id, setId] = useState(RETREATS[0]!.id);
  const { blocks } = RETREATS.find((r) => r.id === id)!;
  const begin = async () => {
    const r: Retreat = { startedAt: Date.now(), blocks };
    await saveRetreat(r);
    for (const [i, c] of changes(r).entries()) {
      await scheduleEnd(endId(r, i), c.block ? BLOCK_TEXT[c.block.kind].title : 'Your quiet time is over', (c.at - r.startedAt) / 1000, { route: '/retreat', bell: true });
    }
  };
  let minute = minuteOfDay(new Date());
  return (
    <>
      <Title>A quiet half day</Title>
      <Body>Sitting, walking, simple work, food and rest, without the phone. It vibrates when it is time for the next part.</Body>
      <Choice options={RETREATS} value={id} onChange={(v) => v && setId(v)} />
      <View style={{ gap: space.sm }}>
        {blocks.map((b, i) => {
          const from = minute;
          minute += b.minutes;
          return <Muted raw key={i}>{formatMinute(from)}  {t(BLOCK_TEXT[b.kind].title)} · {t('{n} min', { n: b.minutes })}</Muted>;
        })}
      </View>
      <Muted raw>{t('About {n} hours in all.', { n: Math.round((totalOf(blocks) / 60) * 10) / 10 })}</Muted>
      <Muted>Take your medicine and eat as usual. If this is a hard time for you, do it with someone, or on another day. You can stop at any moment.</Muted>
      <Button label="Begin now" onPress={() => void begin()} />
    </>
  );
}

function Running({ retreat }: { retreat: Retreat }) {
  const { saveRetreat, addEntry, reminders } = useStore();
  const confirm = useConfirm();
  const [now, setNow] = useState(Date.now());
  const [note, setNote] = useState('');
  useEffect(() => {
    const every = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(every);
  }, []);
  const place = placeAt(retreat, now);

  const stop = async () => {
    for (let i = 0; i < retreat.blocks.length; i++) await cancelEnd(endId(retreat, i));
    if (note.trim()) {
      const at = Date.now();
      await addEntry(newEntry({ id: `p-${at}`, kind: 'daily', createdAt: at, dayKey: logicalDayKey(new Date(at), reminders.window.startMinute), situation: t('After a quiet half day'), thought: note.trim() }));
    }
    await saveRetreat(null);
    router.back();
  };

  if (!place) {
    return (
      <>
        <Display>That was it.</Display>
        <Body>There is nothing to show for it, and that is fine.</Body>
        <Field label="Is there one thing you want to keep?" value={note} onChangeText={setNote} placeholder="Optional" />
        <Button label={note.trim() ? 'Keep it and finish' : 'Finish'} onPress={() => void stop()} />
      </>
    );
  }
  const { title, text } = BLOCK_TEXT[place.block.kind];
  const next = retreat.blocks[place.index + 1];
  return (
    <View style={{ alignItems: 'center', gap: space.lg, paddingTop: space.xl }}>
      <Lamp size={18} />
      <Label raw>{t('{a} of {b}', { a: place.index + 1, b: retreat.blocks.length })}</Label>
      <Display>{title}</Display>
      <Heading style={{ textAlign: 'center' }}>{text}</Heading>
      <Muted raw style={{ fontVariant: ['tabular-nums'] }}>{t('{time} left', { time: formatClock(place.left) })}</Muted>
      {next ? <Muted raw>{t('Then')}: {t(BLOCK_TEXT[next.kind].title)}</Muted> : null}
      <Muted style={{ textAlign: 'center' }}>You can put the phone away now.</Muted>
      <TextLink label="Stop here" onPress={async () => {
        if (await confirm({ title: 'End your quiet time?', message: 'However long it was, it counts for as much as it was.', yes: 'End it', no: 'Go on' })) await stop();
      }} />
    </View>
  );
}
