import * as Device from 'expo-device';
import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import React, { useEffect, useState } from 'react';
import { Platform, ScrollView, StyleSheet, Vibration, View, useWindowDimensions } from 'react-native';
import { Body, Button, Choice, Field, Heading, Muted, Screen, TextLink, Title, useColors } from '../components/ui';
import { loadChecks, saveChecks } from '../data/repo';
import { CHECKS, checkReport, type CheckAction, type CheckResults, type PhoneCheck } from '../domain/phone-check';
import { getLanguage, t } from '../i18n';
import { shareText } from '../services/files';
import { recentErrors } from '../services/last-error';
import { getPermission, requestPermission, scheduleEnd, sendTestCue } from '../services/notifications';
import { ringBell, startRain, stopRain } from '../services/sound';
import { getNewest, updatesOn, versionLine } from '../services/versions';
import { useStore } from '../state/store';
import { space } from '../theme';

const ANSWERS = [{ id: 'ok', label: 'Works' }, { id: 'bad', label: 'Does not work' }] as const;

/** Test the phone in about ten minutes: press, look, answer, send. Results are kept until cleared. */
export default function CheckPhone() {
  const db = useSQLiteContext();
  const c = useColors();
  const { reminders } = useStore();
  const { width, height, fontScale } = useWindowDimensions();
  const [results, setResults] = useState<CheckResults>({});
  const [message, setMessage] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<string | null>(null);
  useEffect(() => { void loadChecks(db).then(setResults); }, [db]);
  // Leaving the page ends the rain.
  useEffect(() => () => stopRain(), []);

  const put = (id: string, change: { ok?: boolean; note?: string }) => {
    const next: CheckResults = { ...results, [id]: { ...(results[id] ?? { ok: true, note: '' }), ...change } };
    setResults(next);
    void saveChecks(db, next);
  };
  const say = (id: string, text: string) => setMessage((m) => ({ ...m, [id]: text }));

  const allowed = async (id: string) => {
    if (Platform.OS === 'web') { say(id, 'This only works on a phone.'); return false; }
    if ((await getPermission()) === 'granted' || (await requestPermission()) === 'granted') return true;
    say(id, 'Notifications are off in your phone’s settings');
    return false;
  };
  const run = async (check: PhoneCheck) => {
    const { id } = check;
    const actions: Record<NonNullable<CheckAction>, () => Promise<void> | void> = {
      bell: async () => { if (!(await ringBell())) say(id, 'The phone could not play it. The reason will be in your report.'); },
      rain: async () => {
        if (!(await startRain())) say(id, 'The phone could not play it. The reason will be in your report.');
        setTimeout(stopRain, 10_000);
      },
      vibrate: () => Vibration.vibrate([0, 200, 200, 200]),
      cue: async () => { if (await allowed(id)) say(id, (await sendTestCue({ ...reminders, chime: true }, 10)) ? 'On its way. Lock your phone now.' : 'The phone refused. The reason will be in your report.'); },
      end: async () => {
        if (!(await allowed(id))) return;
        await scheduleEnd(`check-${Date.now()}`, 'Check this phone', 15, { route: '/check', bell: true });
        say(id, 'Lock your phone now.');
      },
      practice: () => router.push('/practice/sound-silence'),
      voice: () => router.push('/capture'),
      settings: () => router.push('/settings'),
    };
    if (check.action) await actions[check.action]();
  };

  const about = [
    versionLine(),
    `${Platform.OS} ${Device.osVersion ?? ''} ${Device.manufacturer ?? ''} ${Device.modelName ?? ''}`.trim(),
    `${Math.round(width)}x${Math.round(height)}, text ${Math.round(fontScale * 100)}%, ${getLanguage()}`,
  ];
  const answered = CHECKS.filter((x) => results[x.id]).length;
  const report = checkReport(results, about, recentErrors());

  return (
    <Screen style={{ paddingTop: 12 }}>
      <ScrollView contentContainerStyle={{ gap: space.lg, paddingBottom: space.xxl }} keyboardShouldPersistTaps="handled">
        <Title>Check this phone</Title>
        <Body>Press, look, answer. At the end you send one report. About ten minutes, and you can stop and come back.</Body>
        <View style={{ gap: space.xs }}>
          <Muted raw selectable>{versionLine()}</Muted>
          {updatesOn ? (
            <TextLink label="Get the newest version" onPress={async () => {
              setStatus('One moment…');
              setStatus((await getNewest()) === 'newest' ? 'You have the newest version.' : 'It could not be fetched. Check the connection and try again.');
            }} />
          ) : null}
        </View>

        {CHECKS.map((x, i) => {
          const r = results[x.id];
          return (
            <View key={x.id} style={[styles.item, { borderColor: r ? (r.ok ? c.line : c.danger) : c.line }]}>
              <Heading raw>{i + 1}. {t(x.title)}</Heading>
              <Muted>{x.how}</Muted>
              {x.button ? <Button label={x.button} quiet onPress={() => void run(x)} /> : null}
              {message[x.id] ? <Body accessibilityLiveRegion="polite">{message[x.id]!}</Body> : null}
              <Choice options={ANSWERS} value={r ? (r.ok ? 'ok' : 'bad') : null} onChange={(v) => v && put(x.id, { ok: v === 'ok' })} />
              {r && !r.ok ? <Field label="What happened instead?" value={r.note} onChangeText={(note) => put(x.id, { note })} placeholder="I heard nothing, but it vibrated" /> : null}
            </View>
          );
        })}

        <View style={{ gap: space.sm }}>
          <Heading raw>{t('Answered {a} of {b}', { a: answered, b: CHECKS.length })}</Heading>
          <Body raw selectable style={{ fontSize: 13, lineHeight: 19 }}>{report}</Body>
          <Button label={Platform.OS === 'web' ? 'Copy' : 'Send the report'} onPress={async () => setStatus((await shareText(report).catch(() => false)) ? 'Done.' : 'Not sent.')} />
          {status ? <Muted accessibilityLiveRegion="polite">{status}</Muted> : null}
          <TextLink label="Clear the answers" onPress={() => { setResults({}); void saveChecks(db, {}); }} />
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({ item: { borderWidth: StyleSheet.hairlineWidth * 2, borderRadius: 14, padding: space.md, gap: space.sm } });
