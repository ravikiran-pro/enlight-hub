import { router } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Pressable, View } from 'react-native';
import { Body, Button, Chip, Display, Field, Heading, Lamp, Label, Muted, Screen, Title, buzz, useColors } from '../components/ui';
import { formatClock, useCountdown } from '../components/timer';
import { getPractice } from '../domain/practices';
import { FEELING_OPTIONS, HELP_OPTIONS, ONBOARDING_STEPS, REASON_OPTIONS, TRIED_OPTIONS, buildPlan, type OnboardingStep } from '../domain/onboarding';
import { formatMinute, planCues } from '../domain/time';
import type { HelpStyle, Profile, ReasonForExploring, ReminderSettings } from '../domain/types';
import { requestPermission, getPermission } from '../services/notifications';
import { useStore } from '../state/store';
import { space } from '../theme';

const TOTAL = ONBOARDING_STEPS.length;
const INTRO = ONBOARDING_STEPS.indexOf('intro');
const FIRST = ONBOARDING_STEPS.indexOf('firstPractice');

export default function Onboarding() {
  const store = useStore();
  const c = useColors();
  const loaded = useRef(false);
  const [draft, setDraft] = useState<Profile>(store.profile);
  const [step, setStep] = useState(0);
  const [days, setDays] = useState<ReminderSettings>(store.reminders);
  const [practiceNote, setPracticeNote] = useState<string | null>(null);

  useEffect(() => {
    if (!store.ready || loaded.current) return;
    loaded.current = true;
    setDraft(store.profile);
    setStep(Math.min(store.profile.onboardingStep, TOTAL - 1));
    setDays(store.reminders);
  }, [store.ready, store.profile, store.reminders]);

  const current: OnboardingStep = ONBOARDING_STEPS[step] ?? 'intro';

  const goTo = async (next: number, patch: Partial<Profile> = {}) => {
    const clamped = Math.max(0, Math.min(TOTAL - 1, next));
    const d: Profile = { ...draft, ...patch, onboardingStep: clamped };
    setDraft(d);
    setStep(clamped);
    await store.saveProfile(d);
  };

  const next = () => goTo(step + 1);
  const back = () => goTo(step - 1);

  const finish = async () => {
    const plan = buildPlan(draft);
    const profile: Profile = {
      ...draft,
      focusText: draft.focusText.trim() || plan.focusText,
      preferredPracticeIds: draft.preferredPracticeIds.length > 0 ? draft.preferredPracticeIds : plan.practiceIds,
      onboardedAt: Date.now(),
      onboardingStep: 0,
    };
    await store.saveReminders(days);
    await store.saveProfile(profile);
    buzz('success');
    router.replace('/(tabs)/today');
  };

  if (!store.ready) return null;

  return (
    <Screen style={{ paddingTop: 56 }}>
      {current !== 'intro' ? (
        <View style={styles.topRow}>
          <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={back} disabled={step === 0} hitSlop={12}>
            <Muted style={{ opacity: step === 0 ? 0 : 1 }}>Back</Muted>
          </Pressable>
          <View style={styles.dots} accessibilityLabel={`Step ${step} of ${TOTAL - 1}`}>
            {ONBOARDING_STEPS.slice(1).map((s, i) => (
              <View key={s} style={[styles.dot, { backgroundColor: i + 1 <= step ? c.accent : c.line }]} />
            ))}
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Skip this step" onPress={next} hitSlop={12}>
            <Muted>Skip</Muted>
          </Pressable>
        </View>
      ) : null}

      <ScrollView contentContainerStyle={{ paddingBottom: space.xxl, gap: space.lg }} keyboardShouldPersistTaps="handled">
        {step > INTRO && step < FIRST ? (
          <Pressable accessibilityRole="button" onPress={() => goTo(FIRST)} hitSlop={8} style={{ alignSelf: 'flex-start' }}>
            <Muted style={{ color: c.accent }}>Go straight to a practice</Muted>
          </Pressable>
        ) : null}
        {current === 'intro' && (
          <Intro
            onRemember={() => goTo(step + 1)}
            onUnsure={() => goTo(step + 1)}
            onSkip={() => goTo(FIRST)}
          />
        )}

        {current === 'reason' && (
          <Step title="What brought you here?" hint="Choose one. You can change it later.">
            <View style={styles.chips}>
              {REASON_OPTIONS.map((r) => (
                <Chip key={r.id} label={r.label} selected={draft.reason === r.id} onPress={() => setDraft({ ...draft, reason: r.id as ReasonForExploring })} />
              ))}
            </View>
            {draft.reason === 'own' || draft.reason === null ? (
              <Field
                label="In your own words (optional)"
                value={draft.reasonOwnText}
                onChangeText={(t) => setDraft({ ...draft, reasonOwnText: t })}
                placeholder="For example: I want to finish a reply without losing the next twenty minutes."
              />
            ) : null}
            <Button label="Continue" disabled={draft.reason === null && draft.reasonOwnText.trim() === ''} onPress={() => goTo(step + 1, { reason: draft.reason ?? 'own' })} />
          </Step>
        )}

        {current === 'lastTime' && (
          <Step title="Tell me about the last time." hint="Skip any part. “I don’t know” is a valid answer.">
            <Field label="What came right before?" value={draft.lastTimeBefore} onChangeText={(t) => setDraft({ ...draft, lastTimeBefore: t })} placeholder="A message, a pause, a task…" />
            <Field label="What did you do?" value={draft.lastTimeDid} onChangeText={(t) => setDraft({ ...draft, lastTimeDid: t })} placeholder="Opened an app, kept working…" />
            <Field label="When did you notice?" value={draft.lastTimeNoticed} onChangeText={(t) => setDraft({ ...draft, lastTimeNoticed: t })} placeholder="Straight away, later, not at all…" />
            <Button label="Continue" onPress={next} />
          </Step>
        )}

        {current === 'feelings' && (
          <Step title="What did you feel?" hint="Optional. Choose any that fit, or none.">
            <View style={styles.chips}>
              {FEELING_OPTIONS.map((f) => (
                <Chip key={f} label={f} selected={draft.feelings.includes(f)} onPress={() => setDraft({ ...draft, feelings: toggle(draft.feelings, f) })} />
              ))}
            </View>
            <Button label="Continue" onPress={next} />
          </Step>
        )}

        {current === 'tried' && (
          <Step title="What have you tried before?" hint="So I don’t repeat something that did not help.">
            <View style={styles.chips}>
              {TRIED_OPTIONS.map((t) => (
                <Chip key={t} label={t} selected={draft.triedBefore.includes(t)} onPress={() => setDraft({ ...draft, triedBefore: toggle(draft.triedBefore, t) })} />
              ))}
            </View>
            <Button label="Continue" onPress={next} />
          </Step>
        )}

        {current === 'helpStyle' && (
          <Step title="How should I help?" hint="You can change this in the Guide at any time.">
            {HELP_OPTIONS.map((h) => (
              <Pressable
                key={h.id}
                accessibilityRole="radio"
                accessibilityState={{ selected: draft.helpStyle === h.id }}
                accessibilityLabel={`${h.label}. ${h.detail}`}
                onPress={() => setDraft({ ...draft, helpStyle: h.id as HelpStyle })}
                style={[styles.option, { borderColor: draft.helpStyle === h.id ? c.accent : c.line, backgroundColor: draft.helpStyle === h.id ? c.surface : 'transparent' }]}
              >
                <Heading>{h.label}</Heading>
                <Muted>{h.detail}</Muted>
              </Pressable>
            ))}
            <Button label="Continue" onPress={next} />
          </Step>
        )}

        {current === 'day' && <DayStep days={days} setDays={setDays} onContinue={next} />}

        {current === 'firstPractice' && (
          <FirstPractice
            onDone={async (note, status, actualSec, plannedSec) => {
              const now = Date.now();
              await store.addSession({
                id: `s-${now}`,
                practiceId: 'first-reading',
                startedAt: now - actualSec * 1000,
                endedAt: now,
                plannedSec,
                actualSec,
                status,
                note,
                star: false,
                urgeBefore: null,
                urgeAfter: null,
              });
              setPracticeNote(note);
              await goTo(step + 1);
            }}
          />
        )}

        {current === 'plan' && (
          <Plan draft={draft} setDraft={setDraft} practiceNote={practiceNote} onFinish={finish} />
        )}
      </ScrollView>
    </Screen>
  );
}

function toggle(list: string[], item: string): string[] {
  return list.includes(item) ? list.filter((x) => x !== item) : [...list, item];
}

function Intro({ onRemember, onUnsure, onSkip }: { onRemember: () => void; onUnsure: () => void; onSkip: () => void }) {
  const c = useColors();
  return (
    <View style={{ flex: 1, minHeight: 560, justifyContent: 'space-between', paddingTop: 40, paddingBottom: 12 }}>
      <View style={{ alignItems: 'center', marginTop: 60 }}>
        <Lamp size={16} />
      </View>
      <View style={{ gap: space.lg }}>
        <Display style={{ fontSize: 30, lineHeight: 38 }}>Before you picked up your phone, what was happening inside you?</Display>
        <Muted>There is no wrong answer. Nothing is saved yet.</Muted>
      </View>
      <View style={{ gap: space.sm }}>
        <Button label="I remember" onPress={onRemember} />
        <Button label="I have no idea" quiet onPress={onUnsure} />
        <Pressable accessibilityRole="button" accessibilityLabel="Skip to a first exercise" onPress={onSkip} style={{ alignSelf: 'center', paddingVertical: 12 }}>
          <Muted style={{ color: c.muted }}>Skip, and try something first</Muted>
        </Pressable>
      </View>
    </View>
  );
}

function Step({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: space.md }}>
      <Label>Getting started</Label>
      <Title>{title}</Title>
      {hint ? <Muted>{hint}</Muted> : null}
      <View style={{ gap: space.md, marginTop: space.sm }}>{children}</View>
    </View>
  );
}

function DayStep({ days, setDays, onContinue }: { days: ReminderSettings; setDays: (d: ReminderSettings) => void; onContinue: () => void }) {
  const c = useColors();
  const start = days.window.startMinute;
  const end = (days.window.startMinute + days.window.lengthMinute) % 1440;
  const shift = (which: 'start' | 'end', delta: number) => {
    const s = which === 'start' ? (start + delta + 1440) % 1440 : start;
    const e = which === 'end' ? (end + delta + 1440) % 1440 : end;
    let length = (e - s + 1440) % 1440;
    if (length < 240) length = 240; // at least four hours
    setDays({ ...days, window: { startMinute: s, lengthMinute: length } });
  };
  const preview = useMemo(
    () => planCues({ window: days.window, quiet: days.quiet, frequency: days.frequency, random: () => 0.5 }),
    [days],
  );
  const [permission, setPermission] = useState<string>('undetermined');
  useEffect(() => {
    void getPermission().then(setPermission);
  }, []);

  return (
    <Step title="When is your day?" hint="Reminders stay inside these hours. The day can run past midnight.">
      <Row label="Day starts" value={formatMinute(start)} onMinus={() => shift('start', -30)} onPlus={() => shift('start', 30)} />
      <Row label="Day ends" value={formatMinute(end)} onMinus={() => shift('end', -30)} onPlus={() => shift('end', 30)} />
      <View style={styles.chips}>
        {(['few', 'normal', 'often'] as const).map((f) => (
          <Chip key={f} label={f === 'few' ? 'Few' : f === 'normal' ? 'Some' : 'More'} selected={days.frequency === f} onPress={() => setDays({ ...days, frequency: f })} />
        ))}
      </View>
      <Muted>Next cues in this preview: {preview.length === 0 ? 'none' : preview.map(formatMinute).join(', ')}</Muted>
      <View style={styles.chips}>
        <Chip label="Reminders on" selected={days.enabled} onPress={() => setDays({ ...days, enabled: true })} />
        <Chip label="Reminders off" selected={!days.enabled} onPress={() => setDays({ ...days, enabled: false })} />
      </View>
      {days.enabled && permission !== 'granted' ? (
        <Button
          label={permission === 'denied' ? 'Notifications are off in system settings' : 'Allow gentle reminders'}
          quiet
          disabled={permission === 'denied'}
          onPress={async () => setPermission(await requestPermission())}
        />
      ) : null}
      <Muted style={{ color: c.muted }}>Everything works without reminders. You can change these later in Settings.</Muted>
      <Button label="Continue" onPress={onContinue} />
    </Step>
  );
}

function Row({ label, value, onMinus, onPlus }: { label: string; value: string; onMinus: () => void; onPlus: () => void }) {
  const c = useColors();
  return (
    <View style={[styles.row, { borderColor: c.line }]}>
      <Body>{label}</Body>
      <View style={styles.stepper}>
        <Pressable accessibilityRole="button" accessibilityLabel={`Earlier, ${label}`} onPress={onMinus} style={styles.stepBtn}>
          <Heading>−</Heading>
        </Pressable>
        <Body style={{ minWidth: 60, textAlign: 'center', fontVariant: ['tabular-nums'] }}>{value}</Body>
        <Pressable accessibilityRole="button" accessibilityLabel={`Later, ${label}`} onPress={onPlus} style={styles.stepBtn}>
          <Heading>+</Heading>
        </Pressable>
      </View>
    </View>
  );
}

function FirstPractice({ onDone }: { onDone: (note: string, status: 'completed' | 'stopped_early', actualSec: number, plannedSec: number) => void }) {
  const practice = getPractice('first-reading')!;
  const timer = useCountdown(practice.durationSec);
  const [answered, setAnswered] = useState(false);
  const c = useColors();
  const stopped = !timer.done && timer.elapsedSec > 0 && !timer.running;

  return (
    <Step title={practice.title} hint={practice.invitation}>
      <View style={{ alignItems: 'center', gap: space.md, paddingVertical: space.lg }}>
        <Lamp size={timer.running ? 16 : 12} />
        <Title accessibilityLiveRegion="polite" style={{ fontVariant: ['tabular-nums'] }}>
          {formatClock(timer.remainingSec)}
        </Title>
        <Muted>Remaining. You can stop at any time.</Muted>
      </View>
      <View style={{ gap: space.xs }}>
        {practice.steps.map((s) => (
          <Body key={s} style={{ color: c.muted }}>
            · {s}
          </Body>
        ))}
      </View>
      {!timer.running && !timer.done && !answered ? (
        <Button label={timer.elapsedSec > 0 ? 'Continue reading' : 'Begin'} onPress={timer.start} />
      ) : null}
      {timer.running ? <Button label="Stop here" quiet onPress={timer.pause} /> : null}
      {(timer.done || stopped) && !answered ? (
        <View style={{ gap: space.sm }}>
          <Heading>{timer.done ? 'Done. What did you notice?' : 'Stopped. What happened?'}</Heading>
          {['I noticed briefly', 'I’m unsure', 'Try another'].map((label) => (
            <Button
              key={label}
              label={label}
              quiet
              onPress={() => {
                setAnswered(true);
                onDone(label, timer.done ? 'completed' : 'stopped_early', Math.max(1, timer.elapsedSec), practice.durationSec);
              }}
            />
          ))}
        </View>
      ) : null}
    </Step>
  );
}

function Plan({ draft, setDraft, practiceNote, onFinish }: { draft: Profile; setDraft: (p: Profile) => void; practiceNote: string | null; onFinish: () => void }) {
  const c = useColors();
  const plan = useMemo(() => buildPlan(draft), [draft]);
  const focus = draft.focusText || plan.focusText;
  const practiceIds = draft.preferredPracticeIds.length > 0 ? draft.preferredPracticeIds : plan.practiceIds;

  return (
    <Step title="Your starting plan" hint={plan.explanation}>
      {practiceNote ? <Muted>You noted: “{practiceNote}”.</Muted> : null}
      <Field
        label="What you want to notice"
        value={focus}
        onChangeText={(t) => setDraft({ ...draft, focusText: t })}
        multiline
      />
      <View style={{ gap: space.sm }}>
        <Label>Practices to start with</Label>
        {practiceIds.map((id) => {
          const p = getPractice(id);
          if (!p) return null;
          return (
            <Pressable
              key={id}
              accessibilityRole="button"
              accessibilityLabel={`Remove ${p.title} from the plan`}
              onPress={() => setDraft({ ...draft, preferredPracticeIds: practiceIds.filter((x) => x !== id) })}
              style={[styles.option, { borderColor: c.line }]}
            >
              <Body>{p.title}</Body>
              <Muted>{p.durationSec > 0 ? `About ${Math.round(p.durationSec / 60) || 1} min · ` : ''}Tap to remove</Muted>
            </Pressable>
          );
        })}
      </View>
      <Muted>Stored on this phone. AI replies stay off until you allow them in Settings.</Muted>
      <Button label="Start with this plan" onPress={onFinish} />
    </Step>
  );
}

const styles = StyleSheet.create({
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: space.md },
  dots: { flexDirection: 'row', gap: 6 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  option: { borderWidth: StyleSheet.hairlineWidth * 2, borderRadius: 14, padding: space.md, gap: space.xs, minHeight: 48 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: space.sm },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  stepBtn: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
});

