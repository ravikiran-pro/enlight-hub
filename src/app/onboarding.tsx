import { router } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Journey } from '../components/Journey';
import { Rhythm } from '../components/Rhythm';
import { Toggle } from '../components/controls';
import { formatClock, useCountdown } from '../components/timer';
import { Body, Button, Chip, Choice, Display, Field, Heading, Label, Lamp, Muted, Screen, TextLink, Title, buzz, useColors } from '../components/ui';
import { newEntry } from '../domain/entry';
import { DETAIL, FEELING_OPTIONS, HELP_OPTIONS, REASON_OPTIONS, SCROLL_START, TRIED_OPTIONS, buildPlan, stepAfter, stepBefore, stepsFor, type OnboardingStep } from '../domain/onboarding';
import { getPractice } from '../domain/practices';
import { newSession, stageAt } from '../domain/session';
import { logicalDayKey } from '../domain/time';
import type { Profile, ReminderSettings } from '../domain/types';
import { LANGUAGES, getLanguage, t } from '../i18n';
import { useStore } from '../state/store';
import { space } from '../theme';

/**
 * The introduction. One question at a time, each of which changes what follows.
 * Every step is saved, so closing the app returns to the same question.
 */
export default function Onboarding() {
  const store = useStore();
  const c = useColors();
  const loaded = useRef(false);
  const [draft, setDraft] = useState<Profile>(store.profile);
  const [days, setDays] = useState<ReminderSettings>(store.reminders);
  const [said, setSaid] = useState<'remember' | 'unsure' | null>(null);

  useEffect(() => {
    if (!store.ready || loaded.current) return;
    loaded.current = true;
    setDraft(store.profile);
    setDays(store.reminders);
  }, [store.ready, store.profile, store.reminders]);

  if (!store.ready) return null;

  const at = draft.onboardingAt as OnboardingStep;
  const go = async (patch: Partial<Profile>, to?: OnboardingStep) => {
    const next = { ...draft, ...patch };
    const saved = { ...next, onboardingAt: to ?? stepAfter(next, at) };
    setDraft(saved);
    await store.saveProfile(saved);
  };
  const set = (patch: Partial<Profile>) => setDraft((d) => ({ ...d, ...patch }));
  const steps = stepsFor(draft).slice(2);
  const position = steps.indexOf(at);

  const finish = async () => {
    const plan = buildPlan(draft);
    const now = Date.now();
    const { lastTimeBefore: before, lastTimeDid: did, lastTimeNoticed: noticed } = draft;
    if (draft.keepLastTime && (before.trim() || did.trim())) {
      await store.addEntry(newEntry({
        id: `first-${now}`,
        kind: 'incident',
        createdAt: now,
        dayKey: logicalDayKey(new Date(now), days.window.startMinute),
        situation: before.trim(),
        action: did.trim(),
        consequence: noticed.trim(),
        feeling: draft.feelings.filter((f) => f !== 'Nothing in particular').map((f) => t(f)).join(', '),
      }));
    }
    await store.saveReminders(days);
    await store.saveProfile({
      ...draft,
      focusText: draft.focusText.trim() || plan.focusText,
      preferredPracticeIds: draft.preferredPracticeIds.length > 0 ? draft.preferredPracticeIds : plan.practiceIds,
      onboardedAt: now,
    });
    buzz('success');
    router.replace('/(tabs)/today');
  };

  if (at === 'journey') return <Journey onDone={() => void go({})} />;

  if (at === 'intro') {
    return (
      <Screen style={{ paddingTop: 100, paddingBottom: space.lg, justifyContent: 'space-between' }}>
        <View style={{ alignItems: 'center', gap: space.md }}>
          <Choice options={LANGUAGES} value={getLanguage()} onChange={(language) => language && void go({ language }, 'intro')} />
          <Lamp size={16} />
        </View>
        <View style={{ gap: space.lg }}>
          <Display style={{ fontSize: 30, lineHeight: 38 }}>{said === null ? 'Before you picked up your phone, what was happening inside you?' : said === 'remember' ? 'Good. Keep it for yourself.' : 'That is how it is for most of us, most of the time.'}</Display>
          <Muted>{said === null ? 'There is no wrong answer. Nothing is saved.' : 'Return is about noticing a little more often. A few questions will help it fit you.'}</Muted>
        </View>
        <View style={{ gap: space.sm }}>
          {said === null ? (
            <>
              <Button label="I remember" onPress={() => setSaid('remember')} />
              <Button label="I have no idea" quiet onPress={() => setSaid('unsure')} />
            </>
          ) : <Button label="Go on" onPress={() => void go({})} />}
          <View style={{ alignItems: 'center' }}><TextLink label="Skip the questions and try something" onPress={() => void go({}, 'firstPractice')} /></View>
        </View>
      </Screen>
    );
  }

  const detail = draft.reason ? DETAIL[draft.reason] : undefined;
  return (
    <Screen style={{ paddingTop: 52 }}>
      <View style={styles.top}>
        <TextLink label="Back" onPress={() => void go({}, stepBefore(draft, at))} />
        <View accessibilityLabel={t('Step {n} of {total}', { n: position + 1, total: steps.length })} style={styles.dots}>
          {steps.map((s, i) => <View key={s} style={[styles.dot, { backgroundColor: i <= position ? c.accent : c.line }]} />)}
        </View>
        {at === 'plan' ? <View style={{ width: 40 }} /> : <TextLink label="Skip" onPress={() => void go({})} />}
      </View>

      <ScrollView key={at} contentContainerStyle={{ paddingBottom: space.xxl, gap: space.lg }} keyboardShouldPersistTaps="handled">
        {at === 'reason' && (
          <Step title="What brought you here?" hint="You can change this later.">
            {REASON_OPTIONS.map((r) => (
              <Row key={r.id} label={r.label} selected={draft.reason === r.id} onPress={() => (r.id === 'own' ? set({ reason: 'own', detail: null }) : void go({ reason: r.id, detail: null, scrollStart: null }))} />
            ))}
            {draft.reason === 'own' ? (
              <>
                <Field value={draft.reasonOwnText} onChangeText={(v) => set({ reasonOwnText: v })} placeholder="I’d like to finish a reply without losing the next twenty minutes." />
                <Button label="Continue" onPress={() => void go({})} />
              </>
            ) : null}
          </Step>
        )}

        {at === 'detail' && detail ? (
          <Step title={detail.title}>
            {detail.options.map((o) => <Row key={o.id} label={o.label} selected={draft.detail === o.id} onPress={() => void go({ detail: o.id, scrollStart: null })} />)}
          </Step>
        ) : null}

        {at === 'scrollStart' && (
          <Step title="Where does the scrolling start?">
            {SCROLL_START.map((o) => <Row key={o.id} label={o.label} selected={draft.scrollStart === o.id} onPress={() => void go({ scrollStart: o.id })} />)}
          </Step>
        )}

        {at === 'lastTime' && <LastTime draft={draft} set={set} onContinue={() => void go({})} />}

        {at === 'feelings' && (
          <Step title="What did you feel?" hint="Optional. Choose any that fit, or none.">
            <View style={styles.chips}>
              {FEELING_OPTIONS.map((f) => <Chip key={f} label={f} selected={draft.feelings.includes(f)} onPress={() => set({ feelings: toggle(draft.feelings, f) })} />)}
            </View>
            {draft.reason === 'suffering' ? <Muted>If it is more than you can carry alone, please also talk to someone you trust or a doctor. Return is not a replacement for that.</Muted> : null}
            <Button label="Continue" onPress={() => void go({})} />
          </Step>
        )}

        {at === 'tried' && (
          <Step title="What have you tried before?">
            <View style={styles.chips}>
              {TRIED_OPTIONS.map((x) => <Chip key={x} label={x} selected={draft.triedBefore.includes(x)} onPress={() => set({ triedBefore: toggle(draft.triedBefore, x), madeHarder: draft.madeHarder.filter((m) => m !== x) })} />)}
            </View>
            {draft.triedBefore.filter((x) => x !== 'Nothing yet').length > 0 ? (
              <View style={{ gap: space.sm }}>
                <Muted>Did any of these make it harder? I won’t offer them again.</Muted>
                <View style={styles.chips}>
                  {draft.triedBefore.filter((x) => x !== 'Nothing yet').map((x) => <Chip key={x} label={x} selected={draft.madeHarder.includes(x)} onPress={() => set({ madeHarder: toggle(draft.madeHarder, x) })} />)}
                </View>
              </View>
            ) : null}
            <Button label="Continue" onPress={() => void go({})} />
          </Step>
        )}

        {at === 'firstPractice' && <FirstPractice onDone={() => void go({})} />}

        {at === 'helpStyle' && (
          <Step title="How should I talk with you?" hint="You can change this at any time.">
            {HELP_OPTIONS.map((h) => <Row key={h.id} label={h.label} detail={h.detail} selected={draft.helpStyle === h.id} onPress={() => void go({ helpStyle: h.id })} />)}
          </Step>
        )}

        {at === 'day' && (
          <Step title="When is your day?" hint="Reminders stay inside these hours. A day may run past midnight.">
            <Rhythm value={days} onChange={setDays} full={false} />
            <Button label="Continue" onPress={() => void go({})} />
          </Step>
        )}

        {at === 'plan' && <Plan draft={draft} set={set} onFinish={() => void finish()} />}
      </ScrollView>
    </Screen>
  );
}

const toggle = (list: string[], item: string) => (list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);

function Step({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: space.md }}>
      <Title style={{ fontSize: 28, lineHeight: 36 }}>{title}</Title>
      {hint ? <Muted>{hint}</Muted> : null}
      {children}
    </View>
  );
}

function Row({ label, detail, selected, onPress }: { label: string; detail?: string; selected: boolean; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected }} onPress={() => { buzz(); onPress(); }} style={({ pressed }) => [styles.option, { borderColor: selected ? c.accent : c.line, backgroundColor: selected || pressed ? c.surface : 'transparent' }]}>
      <Body>{label}</Body>
      {detail ? <Muted>{detail}</Muted> : null}
    </Pressable>
  );
}

type Moment = 'lastTimeBefore' | 'lastTimeDid' | 'lastTimeNoticed';
const MOMENTS: Array<{ key: Moment; label: string; placeholder: string }> = [
  { key: 'lastTimeBefore', label: 'What came before', placeholder: 'A message, a pause, a hard task…' },
  { key: 'lastTimeDid', label: 'What you did', placeholder: 'Opened an app, spoke over someone…' },
  { key: 'lastTimeNoticed', label: 'When you noticed', placeholder: 'Straight away, twenty minutes later, just now…' },
];

/** The last time, as three moments. The words can be moved if they are in the wrong place. */
function LastTime({ draft, set, onContinue }: { draft: Profile; set: (p: Partial<Profile>) => void; onContinue: () => void }) {
  const swap = (i: number) => {
    const a = MOMENTS[i]!.key;
    const b = MOMENTS[i + 1]!.key;
    set({ [a]: draft[b], [b]: draft[a] });
  };
  const hasWords = MOMENTS.some((m) => draft[m.key].trim());
  return (
    <Step title="Tell me about the last time" hint="Three moments, in order. “I don’t know” is an answer too.">
      {MOMENTS.map((m, i) => (
        <View key={m.key} style={{ gap: 2 }}>
          <Field label={m.label} value={draft[m.key]} onChangeText={(v) => set({ [m.key]: v })} placeholder={m.placeholder} />
          {i < 2 && draft[m.key].trim() && draft[MOMENTS[i + 1]!.key].trim() ? <TextLink label="Swap these two" onPress={() => swap(i)} /> : null}
        </View>
      ))}
      {hasWords ? <Toggle label="Keep this as my first moment" value={draft.keepLastTime} onChange={(v) => set({ keepLastTime: v })} /> : null}
      <Button label="Continue" onPress={onContinue} />
    </Step>
  );
}

/** Try something at once: the weight of the phone, or the end of a sound. */
function FirstPractice({ onDone }: { onDone: () => void }) {
  const [which, setWhich] = useState<'first-reading' | 'sound-silence'>('first-reading');
  return <Trial key={which} id={which} onDone={onDone} onOther={() => setWhich(which === 'first-reading' ? 'sound-silence' : 'first-reading')} />;
}

function Trial({ id, onDone, onOther }: { id: 'first-reading' | 'sound-silence'; onDone: () => void; onOther: () => void }) {
  const { saveSession } = useStore();
  const practice = getPractice(id)!;
  const seconds = 30;
  const timer = useCountdown(seconds);
  const [begun, setBegun] = useState(false);
  const over = timer.done || (begun && !timer.running);
  const answer = async (note: string, then: () => void) => {
    const now = Date.now();
    await saveSession(newSession({ id: `s-${now}`, practiceId: id, startedAt: now - timer.elapsedSec * 1000, endedAt: now, plannedSec: seconds, actualSec: timer.elapsedSec, status: timer.done ? 'completed' : 'stopped_early', note: t(note) }));
    then();
  };
  return (
    <Step title={id === 'first-reading' ? 'Try it now' : 'Listen instead'} hint={practice.invitation}>
      {begun ? (
        <View style={{ alignItems: 'center', gap: space.md, paddingVertical: space.lg }}>
          <Lamp size={16} />
          {!over ? <Heading accessibilityLiveRegion="polite" style={{ textAlign: 'center' }}>{stageAt(practice, timer.elapsedSec, seconds) ?? practice.steps[Math.min(2, Math.floor(timer.elapsedSec / 10))]!}</Heading> : null}
          <Muted raw style={{ fontVariant: ['tabular-nums'] }}>{formatClock(timer.remainingSec)}</Muted>
        </View>
      ) : null}
      {!begun ? <Button label="Begin, half a minute" onPress={() => { setBegun(true); timer.start(); }} /> : null}
      {begun && !over ? <Button label="That is enough" quiet onPress={timer.pause} /> : null}
      {over ? (
        <View style={{ gap: space.sm }}>
          <Heading>What did you notice?</Heading>
          <Button label="I noticed briefly" onPress={() => void answer('I noticed briefly', onDone)} />
          <Button label="I’m unsure" quiet onPress={() => void answer('I’m unsure', onDone)} />
          <Button label="Try another" quiet onPress={() => void answer('Try another', onOther)} />
        </View>
      ) : null}
      {!begun ? <TextLink label={id === 'first-reading' ? 'I would rather listen to a sound' : 'Back to the first one'} onPress={onOther} /> : null}
    </Step>
  );
}

function Plan({ draft, set, onFinish }: { draft: Profile; set: (p: Partial<Profile>) => void; onFinish: () => void }) {
  const plan = useMemo(() => buildPlan(draft), [draft]);
  const [text, setText] = useState(draft.focusText || plan.focusText);
  const ids = draft.preferredPracticeIds.length > 0 ? draft.preferredPracticeIds : plan.practiceIds;
  return (
    <Step title="Where to begin" hint={plan.explanation}>
      <Field value={text} onChangeText={(v) => { setText(v); set({ focusText: v }); }} accessibilityLabel={t('Where to begin')} style={{ fontSize: 18, lineHeight: 27, minHeight: 124 }} />
      <Label>To start with</Label>
      {ids.map((id) => {
        const p = getPractice(id);
        return p ? (
          <View key={id} style={{ gap: 2 }}>
            <Body>{p.title}</Body>
            <Muted>{p.invitation}</Muted>
            {ids.length > 1 ? <TextLink label="Take this out" onPress={() => set({ preferredPracticeIds: ids.filter((x) => x !== id) })} /> : null}
          </View>
        ) : null;
      })}
      <Button label="Begin" onPress={onFinish} />
      <Muted>Everything you write stays on this phone. There is no account.</Muted>
    </Step>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: space.lg },
  dots: { flexDirection: 'row', gap: 6 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  option: { borderWidth: StyleSheet.hairlineWidth * 2, borderRadius: 14, paddingHorizontal: space.md, paddingVertical: 14, gap: 2, minHeight: 52, justifyContent: 'center' },
});
