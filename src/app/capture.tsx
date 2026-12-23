import { router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { FollowUpQuestion } from '../components/FollowUpQuestion';
import { Body, Button, Chip, Field, Heading, Label, Muted, Screen, TextLink, Title, useColors } from '../components/ui';
import { VoiceList, VoiceRecorder } from '../components/VoiceNotes';
import { PART_LABEL, movePart, newEntry, orderedParts } from '../domain/entry';
import { answerFollowUp, nextQuestion } from '../domain/followup';
import { labelOf, themesOf } from '../domain/patterns';
import { logicalDayKey } from '../domain/time';
import type { Entry, EntryPart } from '../domain/types';
import { t } from '../i18n';
import { useStore } from '../state/store';
import { space } from '../theme';

const PLACEHOLDER: Record<EntryPart, string> = {
  situation: 'Stuck on a task, a message arrived…',
  intention: 'Optional',
  feeling: 'Optional',
  thought: 'Optional',
  action: 'Opened an app, kept working, put the phone down…',
  consequence: 'Optional',
};

/** Three short steps for a new moment. Saving works after any of them. */
const STEPS: Array<{ title: string; parts: EntryPart[] }> = [
  { title: 'What came before?', parts: ['situation', 'feeling'] },
  { title: 'What did you do?', parts: ['action', 'thought'] },
  { title: 'What happened next?', parts: ['consequence', 'intention'] },
];

/**
 * Capture a moment, or change one (`?id=`). Every field is optional except that
 * something must be written. Screen time is a manual log and never evidence.
 */
export default function Capture() {
  const { id, kind: startKind } = useLocalSearchParams<{ id?: string; kind?: string }>();
  const { entries, reminders, addEntry, updateEntry, voices, removeVoice } = useStore();
  const c = useColors();
  const existing = useMemo(() => entries.find((e) => e.id === id), [entries, id]);
  const editing = Boolean(existing);

  const [draft, setDraft] = useState<Entry>(() => {
    const now = Date.now();
    return existing ?? newEntry({
      id: `e-${now}`,
      kind: startKind === 'return' || startKind === 'screen_time' ? startKind : 'incident',
      createdAt: now,
      dayKey: logicalDayKey(new Date(now), reminders.window.startMinute),
      prompted: startKind === 'return' ? false : null,
    });
  });
  useEffect(() => {
    if (existing) setDraft(existing);
  }, [existing]);

  // A recording for a moment that was never saved is deleted when this page closes.
  const kept = useRef(editing);
  const recorded = useRef(voices);
  recorded.current = voices;
  useEffect(() => () => {
    if (!kept.current) recorded.current.filter((v) => v.entryId === draft.id).forEach((v) => void removeVoice(v));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const [step, setStep] = useState(0);
  const [app, setApp] = useState('');
  const [minutes, setMinutes] = useState('');
  const [theme, setTheme] = useState('');
  const [saving, setSaving] = useState(false);

  const set = (patch: Partial<Entry>) => setDraft((d) => ({ ...d, ...patch }));
  const themes = themesOf(draft);
  const isScreenTime = draft.kind === 'screen_time' && !editing;
  const spoken = voices.some((v) => v.entryId === draft.id);
  const hasWords = orderedParts(draft).some((p) => draft[p].trim().length > 0) || draft.noticedWhen !== null || spoken;
  const canSave = isScreenTime ? app.trim().length > 0 && Number(minutes) > 0 : hasWords;
  const question = !isScreenTime && (editing || step === STEPS.length - 1) ? nextQuestion(draft) : null;

  const save = async () => {
    if (!canSave || saving) return;
    setSaving(true);
    kept.current = true;
    const trimmed = { ...draft };
    for (const p of orderedParts(draft)) trimmed[p] = draft[p].trim();
    if (isScreenTime) {
      trimmed.situation = t('Time on {app}', { app: app.trim() });
      trimmed.action = t('Manual log: about {n} minutes', { n: Math.round(Number(minutes)) });
    }
    await (editing ? updateEntry(trimmed) : addEntry(trimmed));
    router.back();
  };

  const addTheme = () => {
    const word = theme.trim().toLowerCase();
    if (!word) return;
    set({ tags: [...new Set([...draft.tags, word])], mutedTags: draft.mutedTags.filter((x) => x !== word) });
    setTheme('');
  };
  const removeTheme = (tag: string) => set({ tags: draft.tags.filter((x) => x !== tag), mutedTags: [...new Set([...draft.mutedTags, tag])] });

  const field = (part: EntryPart) => (
    <Field key={part} label={PART_LABEL[part]} value={draft[part]} onChangeText={(v) => set({ [part]: v })} placeholder={PLACEHOLDER[part]} />
  );

  return (
    <Screen style={{ paddingTop: 16 }}>
      <ScrollView contentContainerStyle={{ gap: space.lg, paddingBottom: space.xxl }} keyboardShouldPersistTaps="handled">
        {!editing ? (
          <View style={styles.chips}>
            <Chip label="A moment" selected={draft.kind === 'incident'} onPress={() => set({ kind: 'incident', prompted: null })} />
            <Chip label="I noticed on my own" selected={draft.kind === 'return'} onPress={() => set({ kind: 'return', prompted: false })} />
            <Chip label="Screen time (manual)" selected={draft.kind === 'screen_time'} onPress={() => set({ kind: 'screen_time', prompted: null })} />
          </View>
        ) : null}

        {isScreenTime ? (
          <View style={{ gap: space.md }}>
            <Muted>Enter what you remember. A rough number is enough.</Muted>
            <Field label="Which app or activity?" value={app} onChangeText={setApp} placeholder="Instagram" />
            <Field label="About how many minutes?" value={minutes} onChangeText={setMinutes} keyboardType="number-pad" placeholder="18" />
          </View>
        ) : editing ? (
          <View style={{ gap: space.md }}>
            <Title>Change this moment</Title>
            <Muted>Put the parts in the order they happened. Clear a box to remove that part.</Muted>
            {orderedParts(draft).map((part, i, all) => (
              <View key={part} style={{ gap: 2 }}>
                {field(part)}
                <View style={styles.moveRow}>
                  <Move label={t('Move “{part}” up', { part: t(PART_LABEL[part]) })} char="↑" disabled={i === 0} onPress={() => set({ partOrder: movePart(draft, part, -1) })} />
                  <Move label={t('Move “{part}” down', { part: t(PART_LABEL[part]) })} char="↓" disabled={i === all.length - 1} onPress={() => set({ partOrder: movePart(draft, part, 1) })} />
                </View>
              </View>
            ))}
          </View>
        ) : (
          <View style={{ gap: space.md }}>
            <Label>{t('Step {n} of {total}', { n: step + 1, total: STEPS.length })}</Label>
            <Title>{STEPS[step]!.title}</Title>
            {STEPS[step]!.parts.map(field)}
          </View>
        )}

        {question ? (
          <FollowUpQuestion key={question.field} followUp={question} onAnswer={(v) => setDraft((d) => answerFollowUp(d, question.field, v))} />
        ) : null}

        {!isScreenTime && (editing || step === STEPS.length - 1) ? (
          <View style={{ gap: space.md }}>
            <View style={styles.chips}>
              <Chip label="I chose this on purpose" selected={draft.planned} onPress={() => set({ planned: !draft.planned })} />
            </View>
            {draft.nextPlace ? (
              <Field label="Where did you end up?" value={draft.nextPlace} onChangeText={(v) => set({ nextPlace: v })} placeholder="Another app, shopping, the news…" />
            ) : null}
            <View style={{ gap: space.sm }}>
              <Label>Themes</Label>
              {themes.length === 0 ? <Muted>None yet. Themes connect this moment to others on your map.</Muted> : (
                <View style={styles.chips}>
                  {themes.map((tag) => (
                    <Pressable key={tag} accessibilityRole="button" accessibilityLabel={t('Remove the theme {theme}', { theme: labelOf(tag) })} onPress={() => removeTheme(tag)} style={[styles.theme, { borderColor: c.line }]}>
                      <Body raw style={{ fontSize: 14 }}>{labelOf(tag)} ×</Body>
                    </Pressable>
                  ))}
                </View>
              )}
              <Field value={theme} onChangeText={setTheme} placeholder="Add a theme in your own words" multiline={false} onSubmitEditing={addTheme} returnKeyType="done" />
              {theme.trim() ? <TextLink label="Add theme" onPress={addTheme} /> : null}
            </View>
          </View>
        ) : null}

        {isScreenTime || (!editing && step > 0) ? null : (
          <View style={{ gap: space.sm }}>
            <VoiceList entryId={draft.id} />
            <VoiceRecorder entryId={draft.id} />
          </View>
        )}

        <View style={{ gap: space.sm }}>
          {!editing && !isScreenTime && step < STEPS.length - 1 ? <Button label="Next" onPress={() => setStep(step + 1)} /> : null}
          <Button label={editing ? 'Save changes' : 'Save'} quiet={!editing && !isScreenTime && step < STEPS.length - 1} disabled={!canSave || saving} onPress={save} />
          {!editing && !isScreenTime && step > 0 ? <TextLink label="Back" onPress={() => setStep(step - 1)} /> : null}
        </View>
        <Muted>Nothing is shared. You can change or delete this at any time in Replay.</Muted>
      </ScrollView>
    </Screen>
  );
}

function Move({ label, char, disabled, onPress }: { label: string; char: string; disabled: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} style={[styles.move, disabled && { opacity: 0.25 }]}>
      <Heading>{char}</Heading>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  moveRow: { flexDirection: 'row', justifyContent: 'flex-end' },
  move: { width: 48, height: 44, alignItems: 'center', justifyContent: 'center' },
  theme: { borderWidth: StyleSheet.hairlineWidth * 2, borderRadius: 999, paddingHorizontal: space.md, minHeight: 40, justifyContent: 'center' },
});
