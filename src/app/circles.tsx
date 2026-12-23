import { useSQLiteContext } from 'expo-sqlite';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ScrollView, Share, StyleSheet, View } from 'react-native';
import { useConfirm } from '../components/Confirm';
import { Body, Button, Choice, Field, Heading, Label, Muted, Rule, Screen, TextLink, Title, useColors } from '../components/ui';
import { useNow } from '../components/useNow';
import { CIRCLE_LIMITS, SIGNALS, SIGNAL_TEXT, type CircleView, type Signal } from '../domain/circles';
import { logicalDayKey } from '../domain/time';
import { t } from '../i18n';
import { COMPANION_URL, askCircles } from '../services/companion-client';
import { useStore } from '../state/store';
import { space } from '../theme';

const REASON: Record<string, string> = {
  offline: 'No connection just now. Nothing was changed.',
  code: 'No circle has this code. Check it with the person who sent it.',
  full: 'This circle is full.',
  many: 'You can be in three circles at a time.',
  name: 'Please choose a simple name, without links or numbers.',
  day: 'Too many tries today. Please come back tomorrow.',
};

/** Practising alongside a few people. Names, set phrases and totals. Never what someone wrote. */
export default function Circles() {
  const db = useSQLiteContext();
  const { sessions, entries, reminders } = useStore();
  const now = useNow();
  const [circles, setCircles] = useState<CircleView[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const ask = useCallback(async (path: string, body?: unknown) => {
    setBusy(true);
    const r = await askCircles(db, path, body);
    if ('circles' in r) {
      setCircles(r.circles);
      setProblem(null);
    } else setProblem(REASON[r.error] ?? 'That did not work. Please try again.');
    setBusy(false);
    return 'circles' in r;
  }, [db]);

  const today = logicalDayKey(now, reminders.window.startMinute);
  const count = useMemo(() => {
    const dayOf = (at: number) => logicalDayKey(new Date(at), reminders.window.startMinute);
    return Math.min(CIRCLE_LIMITS.share, sessions.filter((s) => s.status !== 'active' && dayOf(s.endedAt) === today).length + entries.filter((e) => e.kind === 'return' && e.dayKey === today && !e.deleted).length);
  }, [sessions, entries, reminders, today]);

  if (!COMPANION_URL) {
    return (
      <Screen style={{ paddingTop: 12, gap: space.lg }}>
        <Title>Practise alongside others</Title>
        <Body>A circle is a few people who practise in their own places and let each other know they are there. It needs the Return service, which is not set up in this version.</Body>
        <Muted>Everything else in the app works without it.</Muted>
      </Screen>
    );
  }

  return (
    <Screen style={{ paddingTop: 12 }}>
      <ScrollView contentContainerStyle={{ gap: space.lg, paddingBottom: space.xxl }} keyboardShouldPersistTaps="handled">
        <Title>Practise alongside others</Title>
        {problem ? <Body accessibilityLiveRegion="polite">{problem}</Body> : null}
        {circles === null ? (
          <>
            <Body>A few people practise in their own places and let each other know they are there. There is no ranking and no chat.</Body>
            <Body>The others see the name you choose, one of four set phrases, and a total for the whole circle when at least three people share. They never see what you wrote or which practice you did.</Body>
            <Muted>Opening circles connects to the Return service for the first time. It gives this phone a random number, not an account.</Muted>
            <Button label={busy ? 'One moment…' : 'Open circles'} disabled={busy} onPress={() => void ask('')} />
          </>
        ) : (
          <>
            {circles.map((c) => <CircleCard key={c.id} circle={c} count={count} ask={ask} busy={busy} />)}
            {circles.length < CIRCLE_LIMITS.perPerson ? <Enter ask={ask} busy={busy} first={circles.length === 0} /> : null}
          </>
        )}
      </ScrollView>
    </Screen>
  );
}

type Ask = (path: string, body?: unknown) => Promise<boolean>;

function CircleCard({ circle, count, ask, busy }: { circle: CircleView; count: number; ask: Ask; busy: boolean }) {
  const c = useColors();
  const confirm = useConfirm();
  const [open, setOpen] = useState<string | null>(null);
  const mine = circle.members.find((m) => m.me);
  const mySignal = circle.signals.filter((s) => s.memberId === mine?.id).pop()?.signal ?? null;
  const said = (id: string) => circle.signals.filter((s) => s.memberId === id).pop();
  const sure = async (title: string, message: string, yes: string, path: string, body: unknown) => {
    if (await confirm({ title, message, yes, no: 'Cancel', danger: true })) await ask(`/${circle.id}/${path}`, body);
  };
  return (
    <View style={[styles.card, { borderColor: c.line }]}>
      <Heading raw>{circle.name}</Heading>
      {circle.members.map((m) => {
        const s = said(m.id);
        return (
          <View key={m.id} style={{ gap: 2 }}>
            <View style={styles.row}>
              <Body raw style={{ flex: 1 }}>{m.alias}{m.me ? ` (${t('you')})` : ''}{s ? ` · ${t(SIGNAL_TEXT[s.signal])}` : ''}</Body>
              {m.me ? null : <TextLink label="More" onPress={() => setOpen(open === m.id ? null : m.id)} />}
            </View>
            {open === m.id ? (
              <View style={[styles.row, { flexWrap: 'wrap' }]}>
                <TextLink label="Hide this person" onPress={() => void ask(`/${circle.id}/block`, { memberId: m.id })} />
                <TextLink label="Report" danger onPress={() => void sure('Report this person?', 'Their name goes to the person who runs the service, and you will not see them again.', 'Report', 'report', { memberId: m.id })} />
                {circle.owner ? <TextLink label="Remove from the circle" danger onPress={() => void sure('Remove this person?', 'They leave the circle, and the old code stops working.', 'Remove', 'remove', { memberId: m.id })} /> : null}
              </View>
            ) : null}
          </View>
        );
      })}
      <Muted raw>{circle.week.total === null ? t('A total appears when at least three people share.') : t('Together in the last seven days: {n}, from {p} people.', { n: circle.week.total, p: circle.week.people })}</Muted>
      <Label>Let them know</Label>
      <Choice options={SIGNALS.map((id) => ({ id, label: SIGNAL_TEXT[id] }))} value={mySignal} onChange={(v) => v && void ask(`/${circle.id}/signal`, { signal: v as Signal })} />
      <Button label={circle.sharedToday === null ? t('Add my number for today: {n}', { n: count }) : circle.sharedToday === count ? t('Added today: {n}', { n: count }) : t('Change it to {n}', { n: count })} quiet disabled={busy || circle.sharedToday === count} onPress={() => void ask(`/${circle.id}/share`, { count })} />
      {circle.code ? (
        <View style={styles.row}>
          <Body raw selectable style={{ flex: 1 }}>{circle.code}</Body>
          <TextLink label="Invite someone" onPress={() => void Share.share({ message: t('Join my circle “{name}” in Return with this code: {code}', { name: circle.name, code: circle.code! }) }).catch(() => undefined)} />
        </View>
      ) : null}
      <TextLink label="Leave this circle" danger onPress={() => void sure('Leave this circle?', 'Your name and numbers are removed from it straight away.', 'Leave', 'leave', {})} />
    </View>
  );
}

function Enter({ ask, busy, first }: { ask: Ask; busy: boolean; first: boolean }) {
  const [alias, setAlias] = useState('');
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [open, setOpen] = useState(first);
  const done = (ok: boolean) => { if (ok) { setName(''); setCode(''); setOpen(false); } };
  // Circles arrive after the first request, so the form opens itself only when there are none.
  useEffect(() => { if (first) setOpen(true); }, [first]);
  if (!open) return <TextLink label="Start or join another circle" onPress={() => setOpen(true)} />;
  return (
    <View style={{ gap: space.md }}>
      <Field label="What should the others call you?" value={alias} onChangeText={(v) => setAlias(v.slice(0, CIRCLE_LIMITS.alias))} placeholder="It does not have to be your real name" multiline={false} />
      <Field label="I have a code" value={code} onChangeText={setCode} autoCapitalize="characters" autoCorrect={false} placeholder="ABCDE23456" multiline={false} />
      <Button label="Join" disabled={busy || !alias.trim() || !code.trim()} onPress={async () => done(await ask('/join', { alias: alias.trim(), code }))} />
      <Rule />
      <Field label="Or start one. What is it called?" value={name} onChangeText={(v) => setName(v.slice(0, CIRCLE_LIMITS.name))} placeholder="Early mornings" multiline={false} />
      <Button label="Start a circle" quiet disabled={busy || !alias.trim() || !name.trim()} onPress={async () => done(await ask('', { alias: alias.trim(), name: name.trim() }))} />
      <Muted>For adults who know each other. Two people are enough.</Muted>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: StyleSheet.hairlineWidth * 2, borderRadius: 14, padding: space.md, gap: space.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
});
