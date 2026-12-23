import React, { useState } from 'react';
import { View } from 'react-native';
import type { FollowUp } from '../domain/followup';
import { space } from '../theme';
import { Button, Choice, Field, Heading, Muted } from './ui';

/** One question about one moment: tap an answer, or write a few words. */
export function FollowUpQuestion({ followUp, onAnswer }: { followUp: FollowUp; onAnswer: (value: string) => void }) {
  const [text, setText] = useState('');
  return (
    <View style={{ gap: space.sm }}>
      <Heading>{followUp.question}</Heading>
      {followUp.hint ? <Muted>{followUp.hint}</Muted> : null}
      {followUp.options ? (
        <Choice options={followUp.options} value={null} onChange={(v) => v && onAnswer(v)} />
      ) : (
        <>
          <Field value={text} onChangeText={setText} placeholder={followUp.placeholder} />
          <Button label="Add" quiet disabled={text.trim().length === 0} onPress={() => onAnswer(text.trim())} />
        </>
      )}
    </View>
  );
}
