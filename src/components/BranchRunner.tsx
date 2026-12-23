import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { branchWords, nextNode, type BranchStep } from '../domain/branch';
import type { Branch, EntryPart } from '../domain/types';
import { t } from '../i18n';
import { space } from '../theme';
import { formatClock, useCountdown } from './timer';
import { Body, Button, Field, Heading, Lamp, Muted, TextLink, Title } from './ui';

/** One question at a time. The answer decides the next, and every step can be undone. */
export function BranchRunner({ branch, onChange, onDone, onStop }: { branch: Branch; onChange: (words: Partial<Record<EntryPart, string>>) => void; onDone: () => void; onStop: () => void }) {
  const [path, setPath] = useState<BranchStep[]>([]);
  const [at, setAt] = useState(branch.start);
  const [text, setText] = useState('');
  const node = branch.nodes[at]!;

  const answer = (value: string) => {
    const next = [...path, { nodeId: at, answer: value }];
    setPath(next);
    onChange(branchWords(branch, next, t));
    setText('');
    const to = nextNode(node, value);
    if (to) setAt(to);
    else onDone();
  };
  const back = () => {
    const last = path[path.length - 1];
    if (!last) return;
    const rest = path.slice(0, -1);
    setPath(rest);
    onChange(branchWords(branch, rest, t));
    setAt(last.nodeId);
    setText(branch.nodes[last.nodeId]?.write ? last.answer : '');
  };

  return (
    <View key={at} style={{ gap: space.lg }}>
      <Title accessibilityLiveRegion="polite">{node.ask}</Title>
      {node.options ? (
        <View style={{ gap: space.sm }}>{node.options.map((o) => <Button key={o.label} label={o.label} quiet onPress={() => answer(o.label)} />)}</View>
      ) : node.hold ? (
        <Hold seconds={node.hold} onDone={() => answer('')} />
      ) : (
        <>
          <Field value={text} onChangeText={setText} placeholder={node.placeholder} accessibilityLabel={t(node.ask)} />
          <Button label={text.trim() ? 'Continue' : 'I don’t know'} quiet={!text.trim()} onPress={() => answer(text)} />
        </>
      )}
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        {path.length > 0 ? <TextLink label="Back" onPress={back} /> : <View />}
        <TextLink label="Stop here" onPress={onStop} />
      </View>
    </View>
  );
}

function Hold({ seconds, onDone }: { seconds: number; onDone: () => void }) {
  const { start, remainingSec, done } = useCountdown(seconds);
  useEffect(() => { start(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <View style={{ alignItems: 'center', gap: space.md }}>
      <Lamp size={16} />
      {done ? <Heading>That is enough.</Heading> : <Body raw style={{ fontVariant: ['tabular-nums'] }}>{formatClock(remainingSec)}</Body>}
      <Muted style={{ textAlign: 'center' }}>Chest, throat, belly, hands. Or nowhere in particular.</Muted>
      <Button label="Continue" quiet={!done} onPress={onDone} style={{ alignSelf: 'stretch' }} />
    </View>
  );
}
