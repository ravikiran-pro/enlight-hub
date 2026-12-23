import React, { useState } from 'react';
import { Modal, ScrollView, View } from 'react-native';
import { buildAiRequest, type Included, type MemoryFact } from '../domain/ai-request';
import type { AiRequest } from '../domain/ai';
import type { CompanionRequest } from '../domain/companion';
import { t } from '../i18n';
import { space } from '../theme';
import { Toggle } from './controls';
import { Body, Button, Label, Muted, TextLink, Title, useColors } from './ui';

/** Everything that would leave the phone, before it does. What is shown is the object that is sent. */
export function SendPreview({ request, facts, before, remember, onSend, onLocal, onCancel }: {
  request: CompanionRequest;
  facts: MemoryFact[];
  before: { question: string; reply: string } | null;
  remember: boolean;
  onSend: (r: AiRequest) => void;
  onLocal: () => void;
  onCancel: () => void;
}) {
  const c = useColors();
  // Patterns start switched off: they come from moments, so sending them is a choice each time.
  const [include, setInclude] = useState<Included>({ patterns: false, facts: remember, before: true });
  const [raw, setRaw] = useState(false);
  const out = buildAiRequest(request, { facts, before, include });
  return (
    <Modal visible animationType="slide" onRequestClose={onCancel}>
      <View style={{ flex: 1, backgroundColor: c.bg, paddingHorizontal: space.md, paddingTop: 56 }}>
        <ScrollView contentContainerStyle={{ gap: space.lg, paddingBottom: space.xxl }}>
          <Title>This will be sent</Title>
          <Muted>To the Return service and the AI company it uses. Your moments are never sent.</Muted>
          <View style={{ gap: 2 }}><Label>Your question</Label><Body raw>{out.question}</Body></View>
          {request.patterns.length > 0 ? (
            <View style={{ gap: space.xs }}>
              <Toggle label="Patterns from my map" value={include.patterns} onChange={(patterns) => setInclude({ ...include, patterns })} />
              {out.patterns.map((p) => <Muted raw key={p.id}>{p.sentence}</Muted>)}
            </View>
          ) : null}
          {facts.length > 0 ? (
            <View style={{ gap: space.xs }}>
              <Toggle label="What I asked it to remember" value={include.facts} onChange={(f) => setInclude({ ...include, facts: f })} />
              {out.facts.map((f) => <Muted raw key={f}>{f}</Muted>)}
            </View>
          ) : null}
          {before ? (
            <View style={{ gap: space.xs }}>
              <Toggle label="My last question and its answer" value={include.before} onChange={(b) => setInclude({ ...include, before: b })} />
              {out.before ? <Muted raw numberOfLines={2}>{out.before.question}</Muted> : null}
            </View>
          ) : null}
          <Muted raw>{t('Also sent: the style “{style}”, the language, and these texts from the app: {list}.', { style: t(out.style), list: [...out.lessons, ...out.practices].map((x) => t(x.title)).join(', ') || '–' })}</Muted>
          <TextLink label={raw ? 'Hide the exact text' : 'See the exact text'} onPress={() => setRaw(!raw)} />
          {raw ? <Body raw selectable style={{ fontSize: 12, lineHeight: 17 }}>{JSON.stringify(out, null, 1)}</Body> : null}
          <Button label="Send this" onPress={() => onSend(out)} />
          <Button label="Answer on this phone instead" quiet onPress={onLocal} />
          <TextLink label="Cancel" onPress={onCancel} />
        </ScrollView>
      </View>
    </Modal>
  );
}
