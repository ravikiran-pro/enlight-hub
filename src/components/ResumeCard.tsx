import { router } from 'expo-router';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { getPractice } from '../domain/practices';
import { t } from '../i18n';
import { useStore } from '../state/store';
import { space } from '../theme';
import { formatClock } from './timer';
import { Heading, Muted, TextLink, useColors } from './ui';

/** A practice that was cut off: continue it, finish it as it is, or let it go. */
export function ResumeCard() {
  const { activeSession, saveSession, removeSession } = useStore();
  const c = useColors();
  const practice = activeSession ? getPractice(activeSession.practiceId) : undefined;
  if (!activeSession || !practice) return null;
  return (
    <View style={[styles.card, { borderColor: c.accent }]}>
      <Heading>{practice.title}</Heading>
      <Muted raw>{activeSession.actualSec > 0 ? t('You were in the middle of this, at {time}.', { time: formatClock(activeSession.actualSec) }) : t('You had just started this.')}</Muted>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.lg }}>
        <TextLink label="Continue" onPress={() => router.push(`/practice/${practice.id}?resume=1`)} />
        <TextLink label="Keep it as it is" onPress={() => void saveSession({ ...activeSession, status: 'stopped_early', stopReason: 'interrupted' })} />
        <TextLink label="Let it go" onPress={() => void removeSession(activeSession.id)} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({ card: { borderWidth: StyleSheet.hairlineWidth * 2, borderRadius: 14, padding: space.md, gap: space.xs } });
