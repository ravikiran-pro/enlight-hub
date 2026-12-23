import React, { useMemo } from 'react';
import { View } from 'react-native';
import { entryTitle } from '../domain/entry';
import { answerFollowUp, eveningQuestion } from '../domain/followup';
import { logicalDayKey } from '../domain/time';
import type { DayCheck } from '../domain/types';
import { useStore } from '../state/store';
import { space } from '../theme';
import { FollowUpQuestion } from './FollowUpQuestion';
import { Choice, Heading, Label, Muted } from './ui';

export const CAME_UP = [
  { id: 'yes', label: 'Yes' },
  { id: 'no', label: 'No' },
  { id: 'unsure', label: 'Not sure' },
] as const;

/** An empty answer for a day. Unknown parts stay unknown. */
export function emptyCheck(dayKey: string, cameUp: DayCheck['cameUp'], now = Date.now()): DayCheck {
  return { dayKey, cameUp, intended: '', did: '', noticedWhen: null, prompted: null, followedIntention: null, changedOnPurpose: null, burden: null, trialId: null, createdAt: now };
}

/** The evening question: one real moment, or whether the situation came up at all. */
export function EveningCard({ now }: { now: Date }) {
  const { entries, dayChecks, reminders, profile, updateEntry, saveDayCheck } = useStore();
  const dayKey = logicalDayKey(now, reminders.window.startMinute);
  const answered = dayChecks.find((d) => d.dayKey === dayKey);
  const q = useMemo(() => eveningQuestion(entries, dayKey), [entries, dayKey]);

  if (q === null) return null;
  if (q === 'came-up') {
    return (
      <View style={{ gap: space.sm }}>
        <Label>This evening</Label>
        <Heading>Did the situation you are watching come up today?</Heading>
        {profile.focusText ? <Muted raw>{profile.focusText}</Muted> : null}
        <Choice options={CAME_UP} value={answered?.cameUp ?? null} onChange={(v) => v && void saveDayCheck({ ...(answered ?? emptyCheck(dayKey, v)), cameUp: v })} />
        {answered ? <Muted>Thank you. That is enough for today.</Muted> : null}
      </View>
    );
  }
  return (
    <View style={{ gap: space.sm }}>
      <Label>This evening</Label>
      <Muted raw>{entryTitle(q.entry)}</Muted>
      <FollowUpQuestion key={`${q.entry.id}-${q.followUp.field}`} followUp={q.followUp} onAnswer={(v) => void updateEntry(answerFollowUp(q.entry, q.followUp.field, v))} />
    </View>
  );
}
