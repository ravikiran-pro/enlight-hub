import { router } from 'expo-router';
import React from 'react';
import { View } from 'react-native';
import { experimentToday } from '../domain/experiments';
import { getPractice } from '../domain/practices';
import { logicalDayKey } from '../domain/time';
import { t } from '../i18n';
import { useStore } from '../state/store';
import { space } from '../theme';
import { useNow } from './useNow';
import { Body, Button, Label, Muted, TextLink, Title } from './ui';

/** Today's part of a running experiment, or null when there is none. */
export function ExperimentCard() {
  const { experiment, reminders, saveExperiment } = useStore();
  const at = useNow();
  if (!experiment) return null;
  const now = experimentToday(experiment, logicalDayKey(at, reminders.window.startMinute));
  if (!now) return null;
  const practice = now.practiceId ? getPractice(now.practiceId) : undefined;

  if (now.over) {
    return (
      <View style={{ gap: space.sm }}>
        <Label>Your experiment is over</Label>
        <Title>See what the days showed</Title>
        <Button label="Look at it together" onPress={() => router.push('/experiment')} />
      </View>
    );
  }
  if (experiment.status === 'paused') {
    return (
      <View style={{ gap: space.xs }}>
        <Label>Experiment paused</Label>
        <TextLink label="Open it" onPress={() => router.push('/experiment')} />
      </View>
    );
  }
  return (
    <View style={{ gap: space.sm }}>
      <Label raw>{t('Day {n} of {total}', { n: now.day, total: now.def.length })}</Label>
      {now.askToFade ? (
        <>
          <Title>Shall we try without reminders?</Title>
          <Body>For the last days I would send nothing during the day. The evening question stays the same.</Body>
          <Button label="Yes, let them go" onPress={() => void saveExperiment({ ...experiment, fadeAgreed: true })} />
          <Button label="No, keep them" quiet onPress={() => void saveExperiment({ ...experiment, fadeAgreed: false })} />
        </>
      ) : (
        <>
          <Title>{now.plan.title}</Title>
          <Body>{now.plan.task}</Body>
          <Muted raw>{t('Watching for')}: {experiment.situation}</Muted>
          {practice ? <Button label={practice.title} onPress={() => router.push(`/practice/${practice.id}?day=${now.day}`)} /> : null}
          <TextLink label="About this experiment" onPress={() => router.push('/experiment')} />
        </>
      )}
    </View>
  );
}
