import React, { useState } from 'react';
import { View } from 'react-native';
import { toRevisit } from '../domain/history';
import { formatDay, logicalDayKey } from '../domain/time';
import { useStore } from '../state/store';
import { space } from '../theme';
import { Button, Field, Heading, Label, Muted, TextLink } from './ui';

/** Something the person found about a month ago, and one question about it. */
export function RevisitCard({ now }: { now: Date }) {
  const { sessions, entries, revisits, reminders, saveRevisit } = useStore();
  const [changed, setChanged] = useState(false);
  const [note, setNote] = useState('');
  const d = toRevisit({ sessions, entries, revisits, now: now.getTime() });
  if (!d) return null;
  const answer = (a: 'same' | 'changed' | 'later') => void saveRevisit({ targetId: d.id, answer: a, note: note.trim(), createdAt: Date.now() });
  return (
    <View style={{ gap: space.sm }}>
      <Label>About a month ago</Label>
      <Heading raw>“{d.text}”</Heading>
      <Muted raw>{formatDay(logicalDayKey(new Date(d.at), reminders.window.startMinute))}</Muted>
      {changed ? (
        <>
          <Field label="What is different now?" value={note} onChangeText={setNote} placeholder="A few words are enough" />
          <Button label="Save" quiet onPress={() => answer('changed')} />
        </>
      ) : (
        <>
          <Button label="Still like that" quiet onPress={() => answer('same')} />
          <Button label="It has changed" quiet onPress={() => setChanged(true)} />
          <TextLink label="Not now" onPress={() => answer('later')} />
        </>
      )}
    </View>
  );
}
