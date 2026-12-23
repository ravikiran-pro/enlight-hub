import { router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { View } from 'react-native';
import { Button, Display, Lamp, Muted, Screen, TextLink } from '../components/ui';
import { newEntry } from '../domain/entry';
import { logicalDayKey } from '../domain/time';
import { t } from '../i18n';
import { useStore } from '../state/store';
import { space } from '../theme';

/**
 * One breath. Opened by the widget, a long press on the icon, or an NFC tag on a door or
 * a desk (return://moment?place=door).
 */
export default function Moment() {
  const { place } = useLocalSearchParams<{ place?: string }>();
  const { addEntry, reminders, ready } = useStore();
  const [done, setDone] = useState(false);
  const where = (place ?? '').slice(0, 60);
  if (!ready) return null;
  const leave = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)/today'));

  const here = async () => {
    const now = Date.now();
    setDone(true);
    await addEntry(newEntry({ id: `ret-${now}`, kind: 'return', createdAt: now, dayKey: logicalDayKey(new Date(now), reminders.window.startMinute), situation: where ? t('At: {place}', { place: where }) : '', noticedWhen: 'during', prompted: true }));
    setTimeout(leave, 1200);
  };

  return (
    <Screen style={{ justifyContent: 'space-between', paddingTop: 120, paddingBottom: space.xl }}>
      <View style={{ alignItems: 'center', gap: space.xl }}>
        <Lamp size={22} />
        <Display style={{ textAlign: 'center' }}>{done ? 'Good.' : 'One breath before the next thing.'}</Display>
        {where ? <Muted raw>{where}</Muted> : null}
      </View>
      {done ? null : (
        <View style={{ gap: space.sm }}>
          <Button label="I am here" onPress={() => void here()} />
          <Button label="Choose a practice" quiet onPress={() => router.replace('/(tabs)/pause')} />
          <View style={{ alignItems: 'center' }}><TextLink label="Close" onPress={leave} /></View>
        </View>
      )}
    </Screen>
  );
}
