import React, { useState } from 'react';
import { View } from 'react-native';
import { NOTICED_OPTIONS } from '../domain/followup';
import type { Experiment } from '../domain/experiments';
import type { DayCheck } from '../domain/types';
import { space } from '../theme';
import { CAME_UP, emptyCheck } from './dayCheck';
import { Button, Choice, Field, Heading, Muted } from './ui';

const YES_NO = [{ id: 'yes', label: 'Yes' }, { id: 'no', label: 'No' }] as const;
const FOLLOWED = [{ id: 'yes', label: 'Yes' }, { id: 'purpose', label: 'I changed my mind on purpose' }, { id: 'no', label: 'No' }] as const;
const BURDEN = [{ id: '0', label: 'No' }, { id: '1', label: 'A little' }, { id: '2', label: 'Yes' }] as const;
const yes = (v: boolean | null) => (v === null ? null : v ? 'yes' : 'no');

/** The evening question of an experiment. Each answer brings at most one more question. */
export function DayQuestions({ experiment, day, dayKey, existing, onSave }: { experiment: Experiment; day: number; dayKey: string; existing?: DayCheck; onSave: (d: DayCheck) => void }) {
  const [d, setD] = useState<DayCheck>(existing ?? { ...emptyCheck(dayKey, 'unsure'), trialId: experiment.id, trialDay: day });
  const [answered, setAnswered] = useState(Boolean(existing));
  const [open, setOpen] = useState(!existing);
  const set = (p: Partial<DayCheck>) => setD((x) => ({ ...x, ...p }));

  if (!open) {
    return (
      <View style={{ gap: space.sm }}>
        <Muted>Today is answered. Thank you.</Muted>
        <Button label="Change the answer" quiet onPress={() => setOpen(true)} />
      </View>
    );
  }
  const came = answered && d.cameUp === 'yes';
  const noticed = d.noticedWhen !== null && d.noticedWhen !== 'asked';
  const followed = d.changedOnPurpose ? 'purpose' : yes(d.followedIntention);
  return (
    <View style={{ gap: space.md }}>
      <Heading>Did it come up today?</Heading>
      <Muted raw>{experiment.situation}</Muted>
      <Choice options={CAME_UP} value={answered ? d.cameUp : null} onChange={(v) => { if (v) { set({ cameUp: v }); setAnswered(true); } }} />
      {came ? (
        <>
          <Field label="The first time, what did you do?" value={d.did} onChangeText={(v) => set({ did: v })} placeholder="Optional" />
          <Heading>When did you notice?</Heading>
          <Choice options={NOTICED_OPTIONS} value={d.noticedWhen as (typeof NOTICED_OPTIONS)[number]['id']} onChange={(v) => set({ noticedWhen: v as DayCheck['noticedWhen'], prompted: v === 'asked' ? null : d.prompted })} />
          {noticed ? (
            <>
              <Heading>Did a reminder bring it to mind?</Heading>
              <Choice options={YES_NO} value={yes(d.prompted)} onChange={(v) => set({ prompted: v === 'yes' })} />
            </>
          ) : null}
          <Heading>Did you do what you intended?</Heading>
          {experiment.intention ? <Muted raw>{experiment.intention}</Muted> : null}
          <Choice options={FOLLOWED} value={followed} onChange={(v) => set({ followedIntention: v === 'yes', changedOnPurpose: v === 'purpose' })} />
        </>
      ) : null}
      {answered && day % 7 === 0 ? (
        <>
          <Heading>Has this experiment felt like a burden?</Heading>
          <Choice options={BURDEN} value={d.burden === null ? null : (String(d.burden) as '0' | '1' | '2')} onChange={(v) => set({ burden: v === null ? null : Number(v) })} />
        </>
      ) : null}
      {answered ? <Button label="Save today’s answer" onPress={() => { onSave({ ...d, did: d.did.trim() }); setOpen(false); }} /> : null}
    </View>
  );
}
