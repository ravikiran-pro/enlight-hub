import Constants from 'expo-constants';
import * as Device from 'expo-device';
import { useLocalSearchParams } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Platform, ScrollView, View, useWindowDimensions } from 'react-native';
import { Body, Button, Field, Label, Muted, Screen, Title } from '../components/ui';
import { Toggle } from '../components/controls';
import { getPractice } from '../domain/practices';
import { trialSummary } from '../domain/summary';
import { t } from '../i18n';
import { shareText } from '../services/files';
import { lastError } from '../services/last-error';
import { useStore } from '../state/store';
import { space } from '../theme';

/** Two things a tester can send: a summary in numbers, or a problem report. Both are shown in full first. */
export default function ShareScreen() {
  const { kind } = useLocalSearchParams<{ kind?: string }>();
  return (
    <Screen style={{ paddingTop: 12 }}>
      <ScrollView contentContainerStyle={{ gap: space.lg, paddingBottom: space.xxl }} keyboardShouldPersistTaps="handled">
        {kind === 'problem' ? <Problem /> : <Summary />}
      </ScrollView>
    </Screen>
  );
}

function Send({ text }: { text: string }) {
  const [status, setStatus] = useState<string | null>(null);
  return (
    <View style={{ gap: space.md }}>
      <View style={{ gap: space.xs }}>
        <Label>This is all of it</Label>
        <Body raw selectable>{text}</Body>
      </View>
      <Button label={Platform.OS === 'web' ? 'Copy' : 'Choose who gets it'} onPress={async () => {
        const ok = await shareText(text).catch(() => false);
        setStatus(ok ? (Platform.OS === 'web' ? 'Copied.' : 'Handed over.') : 'Not sent.');
      }} />
      {status ? <Muted accessibilityLiveRegion="polite">{status}</Muted> : null}
    </View>
  );
}

function Summary() {
  const store = useStore();
  const [note, setNote] = useState('');
  const lines = useMemo(() => trialSummary({ ...store, now: Date.now(), practiceTitle: (id) => getPractice(id)?.title }), [store]);
  const text = [`Return, ${t('trial summary')}`, ...lines, ...(note.trim() ? ['', note.trim()] : [])].join('\n');
  return (
    <>
      <Title>How it has been going</Title>
      <Body>Numbers only. Nothing you wrote in the app is in here, and no dates.</Body>
      <Field label="Anything to add? (optional)" value={note} onChangeText={setNote} placeholder="What helped, what got in the way" />
      <Send text={text} />
    </>
  );
}

function Problem() {
  const { width, height, fontScale } = useWindowDimensions();
  const [what, setWhat] = useState('');
  const [expected, setExpected] = useState('');
  const [details, setDetails] = useState(true);
  const error = lastError();
  const about = [
    `Return ${Constants.expoConfig?.version ?? '?'}`,
    `${Platform.OS} ${Device.osVersion ?? Platform.Version ?? ''} ${Device.modelName ?? ''}`.trim(),
    `${Math.round(width)}×${Math.round(height)}, ${t('text size')} ${Math.round(fontScale * 100)}%`,
    ...(error ? [error] : []),
  ];
  const text = [t('What happened: {x}', { x: what.trim() || '…' }), t('What I expected: {x}', { x: expected.trim() || '…' }), ...(details ? ['', ...about] : [])].join('\n');
  return (
    <>
      <Title>Something went wrong?</Title>
      <Field label="What happened?" value={what} onChangeText={setWhat} placeholder="The timer stopped when the screen went dark" />
      <Field label="What did you expect?" value={expected} onChangeText={setExpected} placeholder="It would go on and ring at the end" />
      <Toggle label="Include details about the phone" value={details} onChange={setDetails} />
      <Send text={text} />
    </>
  );
}
