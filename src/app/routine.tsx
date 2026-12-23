import { router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useConfirm } from '../components/Confirm';
import { Body, Button, Field, Heading, Label, Muted, Screen, TextLink, useColors } from '../components/ui';
import { PRACTICES, getPractice } from '../domain/practices';
import { MAX_STEPS, STARTERS, changeLength, moveStep, stepFor, type Routine, type RoutineStep } from '../domain/routines';
import { t } from '../i18n';
import { useStore } from '../state/store';
import { space } from '../theme';

/** Put a few practices in a row, in the person's own order and lengths. */
export default function RoutineScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { routines, ready } = useStore();
  if (!ready) return null;
  return <Editor key={id ?? 'new'} existing={routines.find((r) => r.id === id) ?? null} />;
}

const length = (s: RoutineStep) => (s.seconds === 0 ? t('no timer') : s.seconds < 60 ? t('{n} sec', { n: s.seconds }) : t('{n} min', { n: s.seconds / 60 }));

function Editor({ existing }: { existing: Routine | null }) {
  const { saveRoutine, removeRoutine } = useStore();
  const confirm = useConfirm();
  const c = useColors();
  const [name, setName] = useState(existing?.name ?? '');
  const [steps, setSteps] = useState<RoutineStep[]>(existing?.steps ?? []);
  const [adding, setAdding] = useState(false);
  const put = (i: number, s: RoutineStep) => setSteps(steps.map((x, k) => (k === i ? s : x)));

  const save = async () => {
    await saveRoutine({ id: existing?.id ?? `r-${Date.now()}`, name: name.trim() || t('My sequence'), steps, createdAt: existing?.createdAt ?? Date.now() });
    router.back();
  };

  return (
    <Screen style={{ paddingTop: 12 }}>
      <ScrollView contentContainerStyle={{ gap: space.lg, paddingBottom: space.xxl }} keyboardShouldPersistTaps="handled">
        <Field label="Name" value={name} onChangeText={setName} placeholder="Before work" multiline={false} />
        {steps.length === 0 && !existing ? (
          <View style={{ gap: space.sm }}>
            <Muted>Begin from one of these, or add your own below.</Muted>
            {STARTERS.map((s) => <Button key={s.name} label={s.name} quiet onPress={() => { setName(t(s.name)); setSteps(s.steps); }} />)}
          </View>
        ) : null}

        {steps.map((s, i) => {
          const title = t(getPractice(s.practiceId)?.title ?? s.practiceId);
          return (
            <View key={`${s.practiceId}-${i}`} style={[styles.step, { borderColor: c.line }]}>
              <Heading raw>{i + 1}. {title}</Heading>
              <View style={styles.row}>
                {s.seconds > 0 ? <Small label="−" a11y={`${t('Shorter')}: ${title}`} onPress={() => put(i, changeLength(s, -1))} /> : null}
                <Muted raw style={{ minWidth: 64, textAlign: 'center' }}>{length(s)}</Muted>
                {s.seconds > 0 ? <Small label="+" a11y={`${t('Longer')}: ${title}`} onPress={() => put(i, changeLength(s, 1))} /> : null}
                <View style={{ flex: 1 }} />
                {i > 0 ? <Small label="↑" a11y={`${t('Move up')}: ${title}`} onPress={() => setSteps(moveStep(steps, i, -1))} /> : null}
                {i < steps.length - 1 ? <Small label="↓" a11y={`${t('Move down')}: ${title}`} onPress={() => setSteps(moveStep(steps, i, 1))} /> : null}
                <Small label="×" a11y={`${t('Take this out')}: ${title}`} onPress={() => setSteps(steps.filter((_, k) => k !== i))} />
              </View>
            </View>
          );
        })}

        {steps.length < MAX_STEPS ? <TextLink label={adding ? 'Done adding' : 'Add a practice'} onPress={() => setAdding(!adding)} /> : <Muted>Six is enough. Take one out to add another.</Muted>}
        {adding && steps.length < MAX_STEPS ? (
          <View>
            {[...new Set(PRACTICES.map((p) => p.area))].filter((a) => a !== 'Onboarding').map((area) => (
              <View key={area} style={{ gap: 2, paddingBottom: space.md }}>
                <Label>{area}</Label>
                {PRACTICES.filter((p) => p.area === area && p.kind !== 'branch').map((p) => (
                  <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={`${t('Add a practice')}: ${t(p.title)}`} onPress={() => setSteps([...steps, stepFor(p.id)])} style={{ minHeight: 44, justifyContent: 'center' }}>
                    <Body raw>+ {t(p.title)}</Body>
                  </Pressable>
                ))}
              </View>
            ))}
          </View>
        ) : null}

        <Button label="Save" disabled={steps.length === 0} onPress={save} />
        {existing ? (
          <TextLink danger label="Delete this sequence" onPress={async () => {
            if (await confirm({ title: 'Delete this sequence?', message: 'What you did with it stays in your history.', yes: 'Delete', no: 'Keep it', danger: true })) { await removeRoutine(existing.id); router.back(); }
          }} />
        ) : null}
      </ScrollView>
    </Screen>
  );
}

function Small({ label, a11y, onPress }: { label: string; a11y: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={a11y} onPress={onPress} style={styles.small}>
      <Heading raw>{label}</Heading>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  step: { borderBottomWidth: StyleSheet.hairlineWidth, paddingBottom: space.xs },
  row: { flexDirection: 'row', alignItems: 'center' },
  small: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});
