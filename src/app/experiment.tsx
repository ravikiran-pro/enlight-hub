import { router } from 'expo-router';
import React, { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useNow } from '../components/useNow';
import { useConfirm } from '../components/Confirm';
import { DayQuestions } from '../components/DayQuestions';
import { Body, Button, Chip, Field, Heading, Label, Muted, Rule, Screen, TextLink, Title, useColors } from '../components/ui';
import { APPROACH_TEXT, EXPERIMENTS, compareApproaches, experimentResult, experimentToday, getExperimentDef, pause, resume, type Experiment, type ExperimentDef, type Phase3 } from '../domain/experiments';
import { getPractice } from '../domain/practices';
import { logicalDayKey } from '../domain/time';
import { t } from '../i18n';
import { useStore } from '../state/store';
import { space } from '../theme';

const PHASE: Record<Phase3, string> = { watch: 'Watching', practise: 'Practising', alone: 'On your own' };
const CHOICES = ['after-send', 'intention-before-opening', 'urge-observation', 'next-action', 'urge-to-interrupt', 'door-anchor'];

/** Choose an experiment, follow it, and see what it showed. */
export default function ExperimentScreen() {
  const { experiment, experiments, dayChecks, reminders, saveExperiment, saveDayCheck } = useStore();
  const confirm = useConfirm();
  const at = useNow();
  const today = logicalDayKey(at, reminders.window.startMinute);
  const past = experiments.filter((x) => x.status === 'finished' || x.status === 'stopped');
  const now = experiment ? experimentToday(experiment, today) : null;

  return (
    <Screen style={{ paddingTop: 12 }}>
      <ScrollView contentContainerStyle={{ gap: space.lg, paddingBottom: space.xxl }} keyboardShouldPersistTaps="handled">
        {experiment && now ? (
          <>
            <Title>{now.def.title}</Title>
            <Muted raw>{t('Watching for')}: {experiment.situation}</Muted>
            {now.over ? null : <Days def={now.def} day={now.day} />}
            {!now.over && experiment.status === 'running' ? (
              <DayQuestions key={today} experiment={experiment} day={now.day} dayKey={today} existing={dayChecks.find((d) => d.dayKey === today && d.trialId === experiment.id)} onSave={(d) => void saveDayCheck(d)} />
            ) : null}
            <Rule />
            <Result experiment={experiment} today={today} />
            {now.over ? (
              <Button label="Finish" onPress={() => void saveExperiment({ ...experiment, status: 'finished' })} />
            ) : (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.lg }}>
                {experiment.status === 'running'
                  ? <TextLink label="Pause it" onPress={() => void saveExperiment(pause(experiment, today))} />
                  : <TextLink label="Continue" onPress={() => void saveExperiment(resume(experiment, today))} />}
                <TextLink label="Stop here" onPress={async () => {
                  const yes = await confirm({ title: 'Stop this experiment?', message: 'Your answers so far are kept. Stopping is fine, and so is starting another one.', yes: 'Stop', no: 'Keep going' });
                  if (yes) await saveExperiment({ ...experiment, status: 'stopped' });
                }} />
              </View>
            )}
          </>
        ) : (
          <Start today={today} onStart={async (x) => { await saveExperiment(x); router.back(); }} />
        )}
        {past.length > 0 ? (
          <>
            <Rule />
            <Label>Earlier</Label>
            {past.map((x) => <Past key={x.id} x={x} today={today} />)}
          </>
        ) : null}
      </ScrollView>
    </Screen>
  );
}

function Start({ today, onStart }: { today: string; onStart: (x: Experiment) => Promise<void> }) {
  const { profile } = useStore();
  const [defId, setDefId] = useState('fade-14');
  const [situation, setSituation] = useState('');
  const [intention, setIntention] = useState('');
  const options = [...new Set([...profile.preferredPracticeIds.filter((p) => p !== 'first-reading'), ...CHOICES])].slice(0, 8);
  const [practiceId, setPracticeId] = useState(options[0] ?? 'after-send');
  const def = getExperimentDef(defId)!;
  return (
    <View style={{ gap: space.lg }}>
      <Title>Try something over several days</Title>
      <View style={{ gap: space.sm }}>
        {EXPERIMENTS.length > 1 ? (
          <View style={styles.chips}>{EXPERIMENTS.map((d) => <Chip key={d.id} label={d.length === 1 ? t('1 day') : t('{n} days', { n: d.length })} selected={d.id === defId} onPress={() => setDefId(d.id)} />)}</View>
        ) : null}
        <Heading>{def.title}</Heading>
        <Body>{def.summary}</Body>
      </View>
      <Field label="Which situation do you want to watch?" value={situation} onChangeText={setSituation} placeholder="After I reply to a message" />
      <Field label="What would you like to do instead?" value={intention} onChangeText={setIntention} placeholder="Put the phone down" />
      {def.ownPractice ? (
        <View style={{ gap: space.sm }}>
          <Muted>One practice to try</Muted>
          <View style={styles.chips}>{options.map((id) => <Chip key={id} label={getPractice(id)?.title ?? id} selected={practiceId === id} onPress={() => setPracticeId(id)} />)}</View>
        </View>
      ) : null}
      <Button label="Start today" disabled={!situation.trim()} onPress={() => void onStart({ id: `x-${Date.now()}`, defId, situation: situation.trim(), intention: intention.trim(), practiceId, startDay: today, status: 'running', fadeAgreed: null, pausedOn: null, pausedDays: 0, createdAt: Date.now() })} />
      <Muted>You can pause or stop at any time, and nothing is lost. A missed day is only a missed day.</Muted>
    </View>
  );
}

function Days({ def, day }: { def: ExperimentDef; day: number }) {
  const c = useColors();
  return (
    <View accessibilityLabel={t('Day {n} of {total}', { n: day, total: def.length })} style={styles.days}>
      {Array.from({ length: def.length }, (_, i) => (
        <View key={i} style={{ width: 14, height: 14, borderRadius: 7, borderWidth: 1.5, borderColor: i + 1 === day ? c.accent : c.line, backgroundColor: i + 1 < day ? c.line : i + 1 === day ? c.accent : 'transparent' }} />
      ))}
    </View>
  );
}

function Result({ experiment, today }: { experiment: Experiment; today: string }) {
  const { dayChecks, sessions } = useStore();
  const results = experimentResult(experiment, dayChecks, today);
  const two = compareApproaches(sessions, experiment.createdAt);
  const known = results.some((r) => r.opportunities > 0);
  return (
    <View style={{ gap: space.md }}>
      <Heading>What the days show so far</Heading>
      {results.map((r) => (
        <View key={r.phase} style={{ gap: 2 }}>
          <Label>{PHASE[r.phase]}</Label>
          <Body raw>
            {r.opportunities === 0
              ? t('Unknown. It did not come up on a day you answered.')
              : t('Days it came up: {a}. Noticed on your own and did what you intended: {b}.', { a: r.opportunities, b: r.onTheirOwn })}
          </Body>
          <Muted raw>
            {t('Answered {a} of {b} days.', { a: r.answered, b: r.days })}
            {r.changedOnPurpose > 0 ? ` ${t('Changed your plan on purpose: {n}.', { n: r.changedOnPurpose })}` : ''}
          </Muted>
        </View>
      ))}
      {two.return.count + two.observe.count > 0 ? (
        <View style={{ gap: space.sm }}>
          <Label>Two ways of practising</Label>
          {(['return', 'observe'] as const).map((a) => (
            <Body raw key={a}>
              {t(APPROACH_TEXT[a].title)}: {t('{n} times', { n: two[a].count })}{two[a].strain !== null ? `, ${t('strain {n} of 10', { n: two[a].strain! })}` : ''}{two[a].count ? `, ${t('carried on {n} times', { n: two[a].carried })}` : ''}
            </Body>
          ))}
          <Muted>There is no winner. Keep whichever fits the moment.</Muted>
        </View>
      ) : null}
      <View style={{ gap: 2 }}>
        <Label>What this cannot tell you</Label>
        <Muted>{known ? 'These are your own answers over a few days. Noticing more often can also mean it happened more often.' : 'There is not enough here yet to say anything.'}</Muted>
      </View>
    </View>
  );
}

function Past({ x, today }: { x: Experiment; today: string }) {
  const [open, setOpen] = useState(false);
  return (
    <View style={{ gap: space.sm }}>
      <Body raw>{x.situation}</Body>
      <TextLink label={open ? 'Hide' : 'See what it showed'} onPress={() => setOpen(!open)} />
      {open ? <Result experiment={x} today={today} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  days: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
