import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Pressable, ScrollView, StyleSheet, Vibration, View } from 'react-native';
import { Toggle } from '../../components/controls';
import { formatClock, useCountdown } from '../../components/timer';
import { Body, Button, Chip, Choice, Display, Field, Heading, Label, Muted, Screen, TextLink, buzz, useColors } from '../../components/ui';
import { BranchRunner } from '../../components/BranchRunner';
import { BodyOutline, PracticeVisual } from '../../components/visuals';
import { newEntry } from '../../domain/entry';
import { getPractice } from '../../domain/practices';
import { guidanceLevel } from '../../domain/history';
import { STOP_REASONS, newSession, stageAt } from '../../domain/session';
import { logicalDayKey } from '../../domain/time';
import { APPROACH_TEXT, approachFor } from '../../domain/experiments';
import type { Routine } from '../../domain/routines';
import type { Approach, BodyMark, EntryPart, Practice, PracticeSession } from '../../domain/types';
import { t } from '../../i18n';
import { cancelEnd, scheduleEnd } from '../../services/notifications';
import { prepareSound, ringBell, ringIfOpen, startRain, stopRain } from '../../services/sound';
import { useStore } from '../../state/store';
import { space } from '../../theme';

const DURATIONS = [1, 3, 5, 10, 15, 30];
const INTERVALS = [{ id: '0', label: 'None' }, { id: '1', label: 'Every minute' }, { id: '5', label: 'Every 5 min' }, { id: '10', label: 'Every 10 min' }] as const;
const INTENT_REASONS = ['To reply to someone', 'To check one thing', 'To rest on purpose', 'Not sure yet'];
const CARRIED = [{ id: 'yes', label: 'Yes' }, { id: 'little', label: 'A little' }, { id: 'no', label: 'No' }, { id: 'early', label: 'Too early to say' }] as const;
const DEFAULT_FIELDS: NonNullable<Practice['fields']> = [
  { part: 'situation', label: 'Before', placeholder: 'What was happening just before?' },
  { part: 'action', label: 'What I did', placeholder: 'The action, in plain words' },
  { part: 'consequence', label: 'After', placeholder: 'What happened next?' },
];

type Stage = 'invite' | 'active' | 'reflect' | 'saved';

export default function PracticeScreen() {
  const { id, resume, day, routine, step } = useLocalSearchParams<{ id: string; resume?: string; day?: string; routine?: string; step?: string }>();
  const { ready, activeSession, routines } = useStore();
  const practice = getPractice(String(id));
  const [resumed] = useState(() => (resume && activeSession?.practiceId === id ? activeSession : null));
  if (!ready) return null;
  if (!practice) {
    return (
      <Screen style={{ paddingTop: 80, gap: space.md }}>
        <Display>Not found</Display>
        <Body>This practice is not in the library.</Body>
        <Button label="Back" quiet onPress={leave} />
      </Screen>
    );
  }
  const at = Number(step ?? 0);
  const sequence = routines.find((r) => r.id === routine);
  const place = sequence?.steps[at] ? { routine: sequence, at } : null;
  return <Runner key={`${practice.id}-${place ? at : ''}`} practice={practice} resumed={resumed} approach={day ? approachFor(Number(day)) : null} place={place} />;
}

function leave() {
  if (router.canGoBack()) router.back();
  else router.replace('/(tabs)/today');
}

/**
 * The practice runner. One screen handles every kind in the catalogue, so a new
 * practice is a data entry, not a new screen. A session is saved the moment it
 * starts, so a call or a closed app never loses it.
 */
function Runner({ practice, resumed, approach, place }: { practice: Practice; resumed: PracticeSession | null; approach: Approach | null; place: { routine: Routine; at: number } | null }) {
  const { reminders, sessions, saveSession, removeSession, addEntry, profile, saveProfile } = useStore();
  const c = useColors();
  const branch = practice.branch;
  const timed = practice.kind === 'timer' || practice.kind === 'urge' || practice.kind === 'observe';

  const [stage, setStage] = useState<Stage>(resumed ? 'active' : 'invite');
  const ownLength = place?.routine.steps[place.at]?.seconds;
  const [plannedSec, setPlannedSec] = useState(resumed?.plannedSec ?? (ownLength || practice.durationSec));
  const following = place?.routine.steps[place.at + 1] ?? null;
  const [draft, setDraft] = useState<PracticeSession>(() => resumed ?? newSession({ id: `s-${Date.now()}`, practiceId: practice.id, startedAt: Date.now(), plannedSec: practice.durationSec, approach }));
  const [intent, setIntent] = useState<string | null>(null);
  const [words, setWords] = useState<Partial<Record<EntryPart, string>>>({});
  const [marks, setMarks] = useState<Record<string, BodyMark>>({});
  const [finishedAt, setFinishedAt] = useState<number | null>(null);
  const [showSound, setShowSound] = useState(false);
  const patch = (p: Partial<PracticeSession>) => setDraft((d) => ({ ...d, ...p }));

  const timer = useCountdown(plannedSec, resumed?.actualSec ?? 0);
  const sound = profile.sound;
  // Instructions step back as the practice becomes familiar. They are one tap away.
  const [level, setLevel] = useState(() => guidanceLevel(sessions, practice.id));
  const guidance = level === 'quiet' ? null : stageAt(practice, timer.elapsedSec, plannedSec);
  const fields = practice.fields ?? DEFAULT_FIELDS;

  // Keep what has happened so far, every 15 seconds and whenever the app is left.
  const latest = useRef({ draft, elapsed: timer.elapsedSec, stage });
  latest.current = { draft, elapsed: timer.elapsedSec, stage };
  const keep = useCallback(() => {
    const now = latest.current;
    if (now.stage === 'active' && timed) void saveSession({ ...now.draft, plannedSec, actualSec: now.elapsed, endedAt: Date.now(), status: 'active' });
  }, [saveSession, plannedSec, timed]);
  const keepRef = useRef(keep);
  keepRef.current = keep;
  useEffect(() => {
    const every = setInterval(() => keepRef.current(), 15_000);
    const sub = AppState.addEventListener('change', (s) => s !== 'active' && keepRef.current());
    return () => {
      clearInterval(every);
      sub.remove();
      keepRef.current();
      stopRain();
    };
  }, []);

  // The screen stays on while it is being looked at. With the phone put away it may lock.
  useEffect(() => {
    if (!timer.running || practice.phoneAway) return;
    void activateKeepAwakeAsync('practice').catch(() => undefined);
    return () => void deactivateKeepAwake('practice').catch(() => undefined);
  }, [timer.running, practice.phoneAway]);

  // Interval bells.
  const step = sound.interval > 0 ? Math.floor(timer.elapsedSec / (sound.interval * 60)) : 0;
  const lastStep = useRef(step);
  useEffect(() => {
    if (timer.running && step > lastStep.current) void ringIfOpen();
    lastStep.current = step;
  }, [step, timer.running]);

  useEffect(() => {
    if (!timer.done || stage !== 'active') return;
    stopRain();
    if (sound.endBell) void ringIfOpen();
    Vibration.vibrate(practice.phoneAway ? [0, 500, 250, 500] : [0, 300]);
    if (AppState.currentState === 'active') void cancelEnd(draft.id);
  }, [timer.done]); // eslint-disable-line react-hooks/exhaustive-deps

  const run = () => {
    timer.start();
    void prepareSound();
    if (sound.rain) void startRain();
    void scheduleEnd(draft.id, practice.title, plannedSec - timer.elapsedSec, { bell: sound.endBell });
  };
  /** A few seconds of rain when it is switched on, so the choice can be heard. */
  const sampleRain = () => {
    void startRain();
    setTimeout(() => { if (latest.current.stage !== 'active') stopRain(); }, 4000);
  };
  const hold = () => {
    timer.pause();
    stopRain();
    void cancelEnd(draft.id);
  };

  const begin = () => {
    const startedAt = Date.now();
    patch({ startedAt, plannedSec });
    if (sound.startBell) void ringBell();
    run();
    setStage('active');
    void saveSession({ ...draft, startedAt, endedAt: startedAt, plannedSec, status: 'active' });
  };

  const finish = (status: 'completed' | 'stopped_early') => {
    hold();
    const ended = Date.now();
    const done: PracticeSession = { ...draft, status, actualSec: timed ? timer.elapsedSec : Math.round((ended - draft.startedAt) / 1000) };
    setFinishedAt(ended);
    setDraft(done);
    buzz(status === 'completed' ? 'success' : 'light');
    // Inside a sequence the questions wait until the last practice.
    if (following && status === 'completed') void keepAll(done, ended).then(() => setStage('saved'));
    else setStage('reflect');
  };

  /** Save the session, and whatever was written as a moment. */
  const keepAll = async (s: PracticeSession, ended: number) => {
    const now = Date.now();
    const note = s.note.trim();
    // A timed practice lasts as long as its timer ran, not as long as the note took to write.
    await saveSession({ ...s, note, plannedSec: timed ? plannedSec : 0, endedAt: ended });
    const written = Object.fromEntries(Object.entries(words).map(([k, v]) => [k, v?.trim() ?? '']));
    const hasWords = Object.values(written).some(Boolean);
    if (hasWords || note || intent || Object.keys(marks).length > 0) {
      await addEntry(newEntry({
        id: `p-${now}`,
        kind: 'daily',
        createdAt: now,
        dayKey: logicalDayKey(new Date(now), reminders.window.startMinute),
        // Only the person's words. The practice is linked by id, so its title never becomes a theme.
        ...(practice.kind === 'write' || branch ? written : { action: note, intention: intent ? t(intent) : '' }),
        bodyMarks: marks,
        tags: practice.entryTags ?? [],
        practiceId: practice.id,
      }));
    }
  };

  const save = async () => {
    await keepAll(draft, finishedAt ?? Date.now());
    buzz('success');
    setStage('saved');
    setTimeout(leave, 900);
  };

  const stopped = draft.status === 'stopped_early';

  return (
    <Screen style={{ paddingTop: 56 }}>
      <View style={styles.topRow}>
        <TextLink label="Close" onPress={leave} />
        {place ? <Label raw>{place.routine.name} · {t('{a} of {b}', { a: place.at + 1, b: place.routine.steps.length })}</Label> : <Label>{practice.area}</Label>}
      </View>

      <ScrollView contentContainerStyle={{ gap: space.lg, paddingBottom: space.xxl }} keyboardShouldPersistTaps="handled">
        <Display style={{ fontSize: 30, lineHeight: 38 }}>{practice.title}</Display>
        {stage === 'invite' ? <Body style={{ color: c.muted }}>{practice.invitation}</Body> : null}

        {stage === 'invite' && (
          <View style={{ gap: space.lg }}>
            {draft.approach ? (
              <View style={{ gap: 2 }}>
                <Label>Today’s way of doing it</Label>
                <Heading>{APPROACH_TEXT[draft.approach].title}</Heading>
                <Muted>{APPROACH_TEXT[draft.approach].text}</Muted>
              </View>
            ) : null}
            {level === 'full' ? <Steps steps={practice.steps} /> : (
              <View style={{ gap: space.xs }}>
                <Muted>{level === 'quiet' ? 'You know this one, so it stays quiet now.' : 'You have done this before, so here is only the short version.'}</Muted>
                <TextLink label="Guide me again" onPress={() => setLevel('full')} />
              </View>
            )}
            {practice.care ? <Muted>{practice.care}</Muted> : null}
            {practice.insteadId ? <TextLink label="Try something else instead" onPress={() => router.replace(`/practice/${practice.insteadId}`)} /> : null}

            {practice.kind === 'urge' && <Scale label="How strong is the urge right now?" value={draft.urgeBefore} onChange={(n) => patch({ urgeBefore: n })} />}

            {practice.kind === 'intention' && (
              <View style={{ gap: space.sm }}>
                <Label>What is it for?</Label>
                <View style={styles.chips}>
                  {INTENT_REASONS.map((r) => <Chip key={r} label={r} selected={intent === r} onPress={() => setIntent(r)} />)}
                </View>
              </View>
            )}

            {timed && (
              <View style={{ gap: space.sm }}>
                <Label>How long?</Label>
                <View style={styles.chips}>
                  {[...new Set([practice.durationSec / 60, ...DURATIONS, ...(practice.id === 'quiet-time' ? [60, 120] : [])])].sort((a, b) => a - b).map((m) => (
                    <Chip key={m} label={m < 1 ? t('{n} sec', { n: m * 60 }) : t('{n} min', { n: m })} selected={plannedSec === m * 60} onPress={() => setPlannedSec(m * 60)} />
                  ))}
                </View>
                {showSound ? null : <Muted raw>{[sound.startBell && t('Bell at the start'), sound.endBell && t('Bell at the end'), sound.rain && t('Soft rain')].filter(Boolean).join(' · ') || t('No sound')}</Muted>}
                <TextLink label={showSound ? 'Hide sound' : 'Bells and sound'} onPress={() => setShowSound(!showSound)} />
                {showSound ? (
                  <View>
                    <Toggle label="Bell at the start" value={sound.startBell} onChange={(v) => { if (v) void ringBell(); void saveProfile({ ...profile, sound: { ...sound, startBell: v } }); }} />
                    <Toggle label="Bell at the end" value={sound.endBell} onChange={(v) => { if (v) void ringBell(); void saveProfile({ ...profile, sound: { ...sound, endBell: v } }); }} />
                    <Toggle label="Soft rain" value={sound.rain} onChange={(v) => { if (v) sampleRain(); else stopRain(); void saveProfile({ ...profile, sound: { ...sound, rain: v } }); }} />
                    <View style={{ gap: space.sm, paddingTop: space.md }}>
                      <Muted>Bells in between</Muted>
                      <Choice options={INTERVALS} value={String(sound.interval) as (typeof INTERVALS)[number]['id']} onChange={(v) => void saveProfile({ ...profile, sound: { ...sound, interval: Number(v ?? 0) } })} />
                    </View>
                  </View>
                ) : null}
                <Muted>You can end early at any time. That is information, not failure.</Muted>
              </View>
            )}

            {practice.kind === 'write' && (
              <View style={{ gap: space.md }}>
                {fields.map((f) => (
                  <Field key={f.part} label={f.label} placeholder={f.placeholder} value={words[f.part] ?? ''} onChangeText={(v) => setWords({ ...words, [f.part]: v })} />
                ))}
              </View>
            )}

            {timed || branch ? (
              <Button label="Begin" onPress={branch ? () => setStage('active') : begin} />
            ) : practice.kind === 'intention' ? (
              <View style={{ gap: space.sm }}>
                <Button label="Continue on purpose" disabled={!intent} onPress={() => finish('completed')} />
                <Button label="Leave, and come back later" quiet onPress={() => { patch({ note: t('Chose to leave.') }); finish('completed'); }} />
              </View>
            ) : (
              <Button label={practice.kind === 'check' ? 'Done' : 'Continue'} disabled={practice.kind === 'write' && !Object.values(words).some((w) => w?.trim())} onPress={() => finish('completed')} />
            )}
          </View>
        )}

        {stage === 'active' && branch ? <BranchRunner branch={branch} onChange={setWords} onDone={() => finish('completed')} onStop={() => finish('stopped_early')} /> : null}

        {stage === 'active' && !branch && (
          <View style={{ alignItems: 'center', gap: space.lg, paddingVertical: space.md }}>
            <PracticeVisual practice={practice} running={timer.running} />
            <Display raw accessibilityRole="timer" accessibilityLabel={t('{time} left', { time: formatClock(timer.remainingSec) })} style={{ fontSize: 52, lineHeight: 60, fontVariant: ['tabular-nums'] }}>
              {formatClock(timer.remainingSec)}
            </Display>
            {timer.done ? (
              <Heading accessibilityLiveRegion="polite">Time is up.</Heading>
            ) : guidance ? (
              <Heading accessibilityLiveRegion="polite" style={{ textAlign: 'center' }}>{guidance}</Heading>
            ) : practice.phoneAway ? (
              <Heading style={{ textAlign: 'center' }}>Put the phone away now. It vibrates at the end.</Heading>
            ) : level === 'full' ? (
              <Steps steps={practice.steps} center />
            ) : (
              <TextLink label="Guide me again" onPress={() => setLevel('full')} />
            )}
            {practice.tap && !timer.done ? (
              <View style={{ alignSelf: 'stretch', gap: space.sm }}>
                <Button label={practice.tap.label} onPress={() => patch({ taps: draft.taps + 1 })} />
                {practice.tap.kinds.length > 0 ? (
                  <>
                    <View style={[styles.chips, { justifyContent: 'center' }]}>
                      {practice.tap.kinds.map((k) => <Chip key={k} label={k} selected={false} onPress={() => patch({ taps: draft.taps + 1, labels: [...draft.labels, k] })} />)}
                    </View>
                    <Muted style={{ textAlign: 'center' }}>Naming it is optional.</Muted>
                  </>
                ) : null}
              </View>
            ) : null}
            <View style={{ alignSelf: 'stretch', gap: space.sm }}>
              {timer.done ? (
                <Button label="Finish" onPress={() => finish('completed')} />
              ) : (
                <>
                  <Button label={timer.running ? 'Pause it' : 'Continue'} quiet onPress={timer.running ? hold : run} />
                  <Button label="Stop here" quiet onPress={() => finish('stopped_early')} />
                </>
              )}
            </View>
          </View>
        )}

        {stage === 'reflect' && (
          <View style={{ gap: space.lg }}>
            {stopped ? (
              <View style={{ gap: space.sm }}>
                <Heading>What ended it?</Heading>
                <Choice options={STOP_REASONS} value={draft.stopReason} clearable onChange={(v) => patch({ stopReason: v })} />
                {draft.stopReason === 'discomfort' ? <Muted>Stopping was the right thing to do. Something gentler will be offered next.</Muted> : null}
              </View>
            ) : null}
            <Heading>{practice.followUp}</Heading>
            {draft.taps > 0 ? <Muted raw>{tapSummary(draft)}</Muted> : null}
            {practice.kind === 'urge' && <Scale label="And now, how strong is it?" value={draft.urgeAfter} onChange={(n) => patch({ urgeAfter: n })} />}
            {practice.body ? <BodyOutline marks={marks} onChange={setMarks} /> : null}
            {practice.kind !== 'write' ? <Field value={draft.note} onChangeText={(v) => patch({ note: v })} placeholder="Optional. A few words are enough." /> : null}
            {draft.approach ? <Scale label="How much strain did it take?" value={draft.strain} onChange={(n) => patch({ strain: n })} /> : null}
            {draft.approach || practice.family === 'attention' || practice.id === 'effort-non-forcing' ? (
              <View style={{ gap: space.sm }}>
                <Muted>Did anything carry into the next ordinary thing you did?</Muted>
                <Choice options={CARRIED} value={draft.carried} clearable onChange={(v) => patch({ carried: v })} />
              </View>
            ) : null}
            <Pressable accessibilityRole="switch" accessibilityState={{ checked: draft.star }} accessibilityLabel={t('Give myself a private star')} onPress={() => patch({ star: !draft.star })} style={{ minHeight: 48, justifyContent: 'center' }}>
              <Body style={{ color: draft.star ? c.accent : c.muted }}>{draft.star ? '★ Private star kept' : '☆ Private star'}</Body>
              <Muted>For an attempt or a discovery. Never a score.</Muted>
            </Pressable>
            <Button label="Save" onPress={save} />
            <TextLink label="Leave without keeping anything" onPress={async () => { await removeSession(draft.id); setStage('saved'); leave(); }} />
          </View>
        )}

        {stage === 'saved' && (
          <View style={{ paddingVertical: space.xxl, alignItems: 'center' }}>
            {place && following && !stopped ? (
              <View style={{ alignSelf: 'stretch', gap: space.md }}>
                <Muted raw style={{ textAlign: 'center' }}>{place.routine.name} · {t('{a} of {b}', { a: place.at + 1, b: place.routine.steps.length })}</Muted>
                <Button label={t('Next: {title}', { title: t(getPractice(following.practiceId)?.title ?? '') })} onPress={() => router.replace(`/practice/${following.practiceId}?routine=${place.routine.id}&step=${place.at + 1}`)} />
                <Button label="End here" quiet onPress={leave} />
              </View>
            ) : <Body accessibilityLiveRegion="polite">Saved.</Body>}
          </View>
        )}
      </ScrollView>
    </Screen>
  );
}

function tapSummary(s: PracticeSession): string {
  const counts = new Map<string, number>();
  for (const l of s.labels) counts.set(l, (counts.get(l) ?? 0) + 1);
  const kinds = [...counts].map(([k, n]) => `${t(k)} ${n}`).join(', ');
  const base = s.taps === 1 ? t('You tapped once.') : t('You tapped {n} times.', { n: s.taps });
  return `${base}${kinds ? ` ${kinds}.` : ''} ${t('More or fewer is neither better nor worse.')}`;
}

function Steps({ steps, center = false }: { steps: string[]; center?: boolean }) {
  return (
    <View style={{ gap: space.xs }}>
      {steps.map((s) => (center ? <Muted key={s} style={{ textAlign: 'center' }}>{s}</Muted> : (
        <View key={s} style={{ flexDirection: 'row', gap: space.sm }}>
          <Body raw>·</Body>
          <Body style={{ flex: 1 }}>{s}</Body>
        </View>
      )))}
    </View>
  );
}

function Scale({ label, value, onChange }: { label: string; value: number | null; onChange: (n: number) => void }) {
  const c = useColors();
  return (
    <View style={{ gap: space.sm }}>
      <Heading>{label}</Heading>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {Array.from({ length: 11 }, (_, i) => (
          <Pressable key={i} accessibilityRole="button" accessibilityLabel={t('{n} out of 10', { n: i })} accessibilityState={{ selected: value === i }} onPress={() => onChange(i)} style={styles.dot}>
            <Body raw style={{ color: value === i ? c.accent : c.muted, fontWeight: value === i ? '700' : '400', fontSize: value === i ? 22 : 16 }}>{i}</Body>
          </Pressable>
        ))}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Muted>None</Muted>
        <Muted>Very strong</Muted>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: space.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  dot: { width: '9.09%', minHeight: 48, alignItems: 'center', justifyContent: 'center' },
});
