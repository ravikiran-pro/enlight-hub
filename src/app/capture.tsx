import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Body, Button, Chip, Field, Label, Muted, Screen, useColors } from '../components/ui';
import { deriveTags } from '../domain/patterns';
import { logicalDayKey } from '../domain/time';
import type { Entry } from '../domain/types';
import { useStore } from '../state/store';
import { space } from '../theme';

type Kind = 'incident' | 'return' | 'screen_time';

/**
 * Capture a moment. Every field is optional except that something must be written.
 * Screen time is a manual log: Return never reads usage data in this build.
 */
export default function Capture() {
  const { addEntry, reminders } = useStore();
  const c = useColors();
  const [kind, setKind] = useState<Kind>('incident');
  const [situation, setSituation] = useState('');
  const [feeling, setFeeling] = useState('');
  const [thought, setThought] = useState('');
  const [action, setAction] = useState('');
  const [consequence, setConsequence] = useState('');
  const [intention, setIntention] = useState('');
  const [app, setApp] = useState('');
  const [minutes, setMinutes] = useState('');
  const [planned, setPlanned] = useState(false);
  const [saving, setSaving] = useState(false);

  const preview = useMemo(
    () => deriveTags([situation, feeling, thought, action, consequence, intention].join(' ')),
    [situation, feeling, thought, action, consequence, intention],
  );

  const canSave =
    kind === 'screen_time'
      ? app.trim().length > 0 && Number(minutes) > 0
      : [situation, feeling, thought, action, consequence, intention].some((v) => v.trim().length > 0);

  const save = async () => {
    if (!canSave || saving) return;
    setSaving(true);
    const now = Date.now();
    const entry: Entry = {
      id: `e-${now}`,
      kind,
      createdAt: now,
      dayKey: logicalDayKey(new Date(now), reminders.window.startMinute),
      situation: kind === 'screen_time' ? `Time on ${app.trim()}` : situation.trim(),
      feeling: kind === 'screen_time' ? '' : feeling.trim(),
      thought: kind === 'screen_time' ? '' : thought.trim(),
      action: kind === 'screen_time' ? `Manual log: about ${Math.round(Number(minutes))} minutes` : action.trim(),
      consequence: kind === 'screen_time' ? '' : consequence.trim(),
      intention: kind === 'screen_time' ? '' : intention.trim(),
      tags: [],
      source: 'user',
      practiceId: null,
      usefulness: null,
      difficulty: null,
      deleted: false,
      sample: false,
      planned: kind === 'incident' && planned,
    };
    await addEntry(entry);
    router.back();
  };

  return (
    <Screen style={{ paddingTop: 16 }}>
      <ScrollView contentContainerStyle={{ gap: space.lg, paddingBottom: space.xxl }} keyboardShouldPersistTaps="handled">
        <View style={styles.chips}>
          <Chip label="A moment" selected={kind === 'incident'} onPress={() => setKind('incident')} />
          <Chip label="I noticed on my own" selected={kind === 'return'} onPress={() => setKind('return')} />
          <Chip label="Screen time (manual)" selected={kind === 'screen_time'} onPress={() => setKind('screen_time')} />
        </View>

        {kind === 'screen_time' ? (
          <View style={{ gap: space.md }}>
            <Muted>Enter what you remember. Return does not read your phone’s usage data.</Muted>
            <Field label="Which app or activity?" value={app} onChangeText={setApp} placeholder="Instagram" />
            <Field label="About how many minutes?" value={minutes} onChangeText={setMinutes} keyboardType="number-pad" placeholder="18" />
          </View>
        ) : (
          <View style={{ gap: space.md }}>
            <Field label="What was happening?" value={situation} onChangeText={setSituation} placeholder="Stuck on a task, a message arrived…" />
            <Field label="What did you feel?" value={feeling} onChangeText={setFeeling} placeholder="Optional" />
            <Field label="What did you think?" value={thought} onChangeText={setThought} placeholder="Optional" />
            <Field label="What did you do?" value={action} onChangeText={setAction} placeholder="Opened an app, kept working, put the phone down…" />
            <Field label="What came after?" value={consequence} onChangeText={setConsequence} placeholder="Optional" />
            <Field label="What were you hoping for?" value={intention} onChangeText={setIntention} placeholder="Optional" />
          </View>
        )}

        {kind !== 'screen_time' && preview.length > 0 ? (
          <View style={{ gap: space.xs }}>
            <Label>Themes noticed</Label>
            <Body style={{ color: c.muted }}>{preview.join(' · ')}</Body>
            <Muted>These are read from your words.</Muted>
          </View>
        ) : null}

        {kind === 'incident' ? (
          <View style={styles.chips}>
            <Chip label="I chose this on purpose" selected={planned} onPress={() => setPlanned(!planned)} />
          </View>
        ) : null}

        <Button label="Save" disabled={!canSave || saving} onPress={save} />
        <Muted>Nothing is shared. You can delete this entry at any time from Replay.</Muted>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
