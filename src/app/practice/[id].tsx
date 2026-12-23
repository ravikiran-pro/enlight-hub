import { router, useLocalSearchParams } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Pressable, View } from 'react-native';
import { Body, Button, Chip, Display, Field, Heading, Label, Lamp, Muted, Screen, buzz, useColors } from '../../components/ui';
import { formatClock, useCountdown } from '../../components/timer';
import { getPractice } from '../../domain/practices';
import { logicalDayKey } from '../../domain/time';
import type { PracticeSession } from '../../domain/types';
import { newEntry } from '../../domain/entry';
import { useStore } from '../../state/store';
import { space } from '../../theme';

const DURATIONS = [1, 3, 5, 10, 20];
const INTENT_REASONS = ['To reply to someone', 'To check one thing', 'To rest on purpose', 'Not sure yet'];

type Stage = 'invite' | 'active' | 'reflect' | 'saved';

/**
 * The practice runner. One screen handles every kind in the catalogue, so a new
 * practice is a data entry, not a new screen. Every session ends with a question
 * and can always be stopped; stopping early is recorded as information.
 */
export default function PracticeRunner() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const practice = useMemo(() => getPractice(String(id)), [id]);
  const { reminders, addSession, addEntry, profile } = useStore();
  const c = useColors();

  const [stage, setStage] = useState<Stage>('invite');
  const [plannedSec, setPlannedSec] = useState(practice?.durationSec ?? 0);
  const [openedAt] = useState(() => Date.now());
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [urgeBefore, setUrgeBefore] = useState<number | null>(null);
  const [urgeAfter, setUrgeAfter] = useState<number | null>(null);
  const [intent, setIntent] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [star, setStar] = useState(false);
  const [written, setWritten] = useState({ before: '', did: '', after: '' });
  const [finishedAt, setFinishedAt] = useState<number | null>(null);
  const [result, setResult] = useState<'completed' | 'stopped_early' | null>(null);

  const timer = useCountdown(plannedSec);

  if (!practice) {
    return (
      <Screen style={{ paddingTop: 80, gap: space.md }}>
        <Display>Not found</Display>
        <Body>This practice is not in the library.</Body>
        <Button label="Back" quiet onPress={() => router.back()} />
      </Screen>
    );
  }

  const isTimed = practice.kind === 'timer' || practice.kind === 'urge';
  const isUntimedTimer = practice.kind === 'observe';

  const begin = () => {
    setStartedAt(Date.now());
    if (isTimed) timer.start();
    setStage('active');
  };

  const finish = (status: 'completed' | 'stopped_early') => {
    timer.pause();
    setFinishedAt(Date.now());
    setResult(status);
    setStage('reflect');
    buzz(status === 'completed' ? 'success' : 'light');
  };

  const save = async () => {
    const now = Date.now();
    // A timed practice lasts as long as its timer ran, not as long as the note took to write.
    const actualSec = isTimed ? timer.elapsedSec : Math.max(0, Math.round(((finishedAt ?? now) - (startedAt ?? openedAt)) / 1000));
    const session: PracticeSession = {
      id: `s-${now}`,
      practiceId: practice.id,
      startedAt: startedAt ?? openedAt,
      endedAt: now,
      plannedSec,
      actualSec,
      status: result ?? 'completed',
      note: practice.kind === 'write' || practice.kind === 'intention' ? intent ?? '' : note.trim(),
      star,
      urgeBefore,
      urgeAfter,
    };
    await addSession(session);

    const writtenEntry = practice.kind === 'write' && (written.before || written.did || written.after);
    const reflectionEntry = practice.kind !== 'write' && note.trim().length > 0;
    if (writtenEntry || reflectionEntry || intent) {
      const entry = newEntry({
        id: `p-${now}`,
        kind: 'daily',
        createdAt: now,
        dayKey: logicalDayKey(new Date(now), reminders.window.startMinute),
        // Only the person's words. The practice is linked by id, so its title never becomes a theme.
        situation: writtenEntry ? written.before : '',
        action: writtenEntry ? written.did : note.trim(),
        consequence: writtenEntry ? written.after : '',
        intention: intent ?? '',
        practiceId: practice.id,
      });
      await addEntry(entry);
    }
    buzz('success');
    setStage('saved');
    setTimeout(() => router.back(), 900);
  };

  return (
    <Screen style={{ paddingTop: 64 }}>
      <View style={styles.topRow}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close practice" onPress={() => router.back()} hitSlop={12}>
          <Muted>Close</Muted>
        </Pressable>
        <Label>{practice.area}</Label>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView contentContainerStyle={{ gap: space.lg, paddingBottom: space.xxl }} keyboardShouldPersistTaps="handled">
        <Display style={{ fontSize: 30, lineHeight: 38 }}>{practice.title}</Display>
        <Body style={{ color: c.muted }}>{practice.invitation}</Body>

        {stage === 'invite' && (
          <View style={{ gap: space.lg }}>
            <View style={{ gap: space.xs }}>
              {practice.steps.map((s) => (
                <Body key={s} style={{ color: c.ink }}>· {s}</Body>
              ))}
            </View>

            {practice.kind === 'urge' && (
              <Scale label="How strong is the urge right now?" value={urgeBefore} onChange={setUrgeBefore} />
            )}

            {practice.kind === 'intention' && (
              <View style={{ gap: space.sm }}>
                <Label>What is it for?</Label>
                <View style={styles.chips}>
                  {INTENT_REASONS.map((r) => (
                    <Chip key={r} label={r} selected={intent === r} onPress={() => setIntent(r)} />
                  ))}
                </View>
              </View>
            )}

            {isTimed && (
              <View style={{ gap: space.sm }}>
                <Label>How long?</Label>
                <View style={styles.chips}>
                  {DURATIONS.map((m) => (
                    <Chip
                      key={m}
                      label={`${m} min`}
                      selected={plannedSec === m * 60}
                      onPress={() => setPlannedSec(m * 60)}
                    />
                  ))}
                </View>
                <Muted>You can end early at any time. That is information, not failure.</Muted>
              </View>
            )}

            {practice.kind === 'write' && (
              <View style={{ gap: space.md }}>
                <Field label="Before" value={written.before} onChangeText={(t) => setWritten({ ...written, before: t })} placeholder="What was happening just before?" />
                <Field label="What I did" value={written.did} onChangeText={(t) => setWritten({ ...written, did: t })} placeholder="The action, in plain words" />
                <Field label="After" value={written.after} onChangeText={(t) => setWritten({ ...written, after: t })} placeholder="What happened next?" />
              </View>
            )}

            {practice.kind === 'check' && <Muted>Notice the cue, take one breath, and continue. Record it on the Pause screen if you want.</Muted>}

            {practice.kind === 'write' ? (
              <Button label="Continue" onPress={() => finish('completed')} />
            ) : practice.kind === 'intention' ? (
              <View style={{ gap: space.sm }}>
                <Button label="Continue on purpose" disabled={!intent} onPress={() => { setResult('completed'); setStartedAt(Date.now()); setStage('reflect'); }} />
                <Button label="Leave, and come back later" quiet onPress={() => { setResult('stopped_early'); setStartedAt(Date.now()); setStage('reflect'); }} />
              </View>
            ) : (
              <Button label={practice.kind === 'check' ? 'Done' : 'Begin'} onPress={practice.kind === 'check' ? () => { setResult('completed'); setStartedAt(Date.now()); setStage('reflect'); } : begin} />
            )}
          </View>
        )}

        {stage === 'active' && (
          <View style={{ alignItems: 'center', gap: space.lg, paddingVertical: space.lg }}>
            <Lamp size={timer.running ? 18 : 12} />
            {isTimed ? (
              <Display accessibilityLiveRegion="polite" style={{ fontSize: 56, lineHeight: 64, fontVariant: ['tabular-nums'] }}>
                {formatClock(timer.remainingSec)}
              </Display>
            ) : null}
            {isUntimedTimer ? <Body>Attention on the present. Tap when you notice.</Body> : null}
            {practice.steps.map((s) => (
              <Muted key={s} style={{ textAlign: 'center' }}>{s}</Muted>
            ))}
            {timer.done ? <Heading>Time is up.</Heading> : null}
            <View style={{ alignSelf: 'stretch', gap: space.sm }}>
              {timer.done ? (
                <Button label="Finish" onPress={() => finish('completed')} />
              ) : (
                <>
                  <Button label={timer.running ? 'Pause' : 'Resume'} quiet onPress={() => (timer.running ? timer.pause() : timer.start())} />
                  <Button label="Stop here" quiet onPress={() => finish('stopped_early')} />
                </>
              )}
            </View>
          </View>
        )}

        {stage === 'reflect' && (
          <View style={{ gap: space.lg }}>
            <Heading>{result === 'stopped_early' ? 'You stopped. What happened?' : 'What did you notice?'}</Heading>
            <Body style={{ color: c.muted }}>{practice.followUp}</Body>
            {practice.kind === 'urge' && <Scale label="And now, how strong is it?" value={urgeAfter} onChange={setUrgeAfter} />}
            {practice.kind !== 'write' && (
              <Field value={note} onChangeText={setNote} placeholder="Optional. Skip if you prefer." multiline />
            )}
            {practice.kind === 'write' && <Muted>Your written notes are kept with this practice.</Muted>}
            <Pressable accessibilityRole="switch" accessibilityState={{ checked: star }} accessibilityLabel="Give myself a private star" onPress={() => setStar(!star)} style={styles.star}>
              <Body style={{ color: star ? c.accent : c.muted }}>{star ? '★ Private star kept' : '☆ Private star'}</Body>
            </Pressable>
            <Muted>Private stars mark an attempt, a discovery or a minute of silence. They are never scores.</Muted>
            <Button label="Save" onPress={save} />
          </View>
        )}

        {stage === 'saved' && (
          <View style={{ paddingVertical: space.xxl, alignItems: 'center', gap: space.md }}>
            <Lamp size={14} />
            <Body accessibilityLiveRegion="polite">Saved.</Body>
          </View>
        )}
      </ScrollView>
    </Screen>
  );
}

function Scale({ label, value, onChange }: { label: string; value: number | null; onChange: (n: number) => void }) {
  return (
    <View style={{ gap: space.sm }}>
      <Label>{label}</Label>
      <View style={styles.scale}>
        {Array.from({ length: 11 }, (_, i) => (
          <Pressable
            key={i}
            accessibilityRole="button"
            accessibilityLabel={`${i} out of 10`}
            accessibilityState={{ selected: value === i }}
            onPress={() => onChange(i)}
            style={[styles.scaleDot, value === i && { transform: [{ scale: 1.2 }] }]}
          >
            <Muted style={{ fontWeight: value === i ? '700' : '400' }}>{i}</Muted>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: space.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  scale: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  scaleDot: { width: 40, height: 44, alignItems: 'center', justifyContent: 'center' },
  star: { minHeight: 48, justifyContent: 'center' },
});

