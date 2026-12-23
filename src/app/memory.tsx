import React, { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Toggle } from '../components/controls';
import { Body, Button, Field, Muted, Screen, TextLink, Title } from '../components/ui';
import { useStore } from '../state/store';
import { space } from '../theme';

/** What the guide may remember. Each sentence is here because the person said yes to it. */
export default function Memory() {
  const { facts, saveFact, removeFact, consent, saveConsent } = useStore();
  const [text, setText] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const save = async () => {
    await saveFact({ id: editing ?? `f-${Date.now()}`, text: text.trim(), createdAt: facts.find((f) => f.id === editing)?.createdAt ?? Date.now() });
    setText('');
    setEditing(null);
  };
  return (
    <Screen style={{ paddingTop: 12 }}>
      <ScrollView contentContainerStyle={{ gap: space.lg, paddingBottom: space.xxl }} keyboardShouldPersistTaps="handled">
        <Title>What the guide remembers</Title>
        <Muted>Only sentences you approved. They stay on this phone, and you see them before they are sent with a question.</Muted>
        <Toggle label="Use these with AI questions" value={consent.memory} onChange={(memory) => void saveConsent({ ...consent, memory })} />
        {facts.length === 0 ? <Body>Nothing yet.</Body> : null}
        {facts.map((f) => (
          <View key={f.id} style={{ gap: 2 }}>
            <Body raw>{f.text}</Body>
            <View style={{ flexDirection: 'row', gap: space.lg }}>
              <TextLink label="Change" onPress={() => { setEditing(f.id); setText(f.text); }} />
              <TextLink label="Forget this" danger onPress={() => void removeFact(f.id)} />
            </View>
          </View>
        ))}
        <Field label={editing ? 'Change it' : 'Add something yourself'} value={text} onChangeText={(v) => setText(v.slice(0, 200))} placeholder="I work nights, so my evening is the morning" />
        <Button label="Save" quiet disabled={!text.trim()} onPress={() => void save()} />
      </ScrollView>
    </Screen>
  );
}
