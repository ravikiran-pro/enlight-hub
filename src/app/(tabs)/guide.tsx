import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import React, { useEffect, useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';
import { SendPreview } from '../../components/SendPreview';
import { Body, Button, Chip, Field, Label, Muted, Screen, TextLink, useColors } from '../../components/ui';
import { insertMessage, listMessages } from '../../data/repo';
import type { AiRequest } from '../../domain/ai';
import { LocalCompanion, explainSources, retrieve, type CompanionRequest } from '../../domain/companion';
import { derivePatterns } from '../../domain/patterns';
import { getPractice } from '../../domain/practices';
import type { ChatMessage, HelpStyle } from '../../domain/types';
import { t } from '../../i18n';
import { COMPANION_URL, askService } from '../../services/companion-client';
import { useStore } from '../../state/store';
import { space } from '../../theme';

const STYLES: Array<{ id: HelpStyle; label: string }> = [
  { id: 'gentle', label: 'Gentle' },
  { id: 'direct', label: 'Direct' },
  { id: 'quiet', label: 'Quiet' },
  { id: 'comparative', label: 'Compare' },
  { id: 'socratic', label: 'Only questions' },
  { id: 'challenging', label: 'Push back' },
];

const local = new LocalCompanion();

/**
 * The guide: grounded in approved lessons and the person's own patterns. With AI allowed,
 * the person sees everything that will be sent, each time. Every reply can show its sources.
 */
export default function Guide() {
  const db = useSQLiteContext();
  const { profile, entries, decisions, consent, facts, saveProfile, saveFact, checkCare, openCare } = useStore();
  const c = useColors();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [style, setStyle] = useState<HelpStyle>(profile.helpStyle);
  const [openWhy, setOpenWhy] = useState<string | null>(null);
  const [preview, setPreview] = useState<CompanionRequest | null>(null);
  const [offer, setOffer] = useState<string | null>(null);
  const listRef = useRef<FlatList<ChatMessage>>(null);

  // Read again when moments change: deleting one also clears replies that used it.
  useEffect(() => {
    void listMessages(db).then(setMessages);
  }, [db, entries, decisions]);

  const remote = consent.aiSharing && COMPANION_URL !== undefined;
  const [lastAnswer, lastQuestion] = [messages[messages.length - 1], messages[messages.length - 2]];
  const before = lastAnswer?.role === 'companion' && lastQuestion?.role === 'user' ? { question: lastQuestion.content, reply: lastAnswer.content } : null;

  const ask = () => {
    const question = input.trim();
    if (!question || busy) return;
    // Nobody in danger should be talking to a program. The words stay in the box and go nowhere.
    if (checkCare(question)) return;
    const patterns = derivePatterns(entries, decisions).filter((p) => p.status !== 'rejected');
    const request: CompanionRequest = { question, style, profile, patterns, ...retrieve(question) };
    if (remote) setPreview(request);
    else void answer(request, null);
  };

  const answer = async (request: CompanionRequest, toSend: AiRequest | null) => {
    setPreview(null);
    setOffer(null);
    setBusy(true);
    const now = Date.now();
    const add = async (m: ChatMessage) => {
      await insertMessage(db, m);
      setMessages((all) => [...all, m]);
    };
    try {
      const result = toSend ? await askService(db, toSend) : null;
      if (result?.ok && result.reply.kind === 'care') return openCare();
      setInput('');
      await add({ id: `u-${now}`, role: 'user', content: request.question, createdAt: now, sourceIds: [], entryIds: [] });
      let text: string;
      let sourceIds: string[];
      if (result?.ok) {
        text = [result.reply.text, result.reply.question].filter(Boolean).join('\n\n');
        sourceIds = [...new Set([...result.reply.sourceIds, ...(result.reply.practiceId ? [result.reply.practiceId] : [])])];
        setOffer(result.reply.fact);
      } else {
        const reply = await local.reply(request);
        text = result ? `${t(result.notice)}\n\n${reply.text}` : reply.text;
        sourceIds = reply.sourceIds;
      }
      await add({
        id: `c-${Date.now()}`,
        role: 'companion',
        content: text,
        createdAt: Date.now(),
        sourceIds,
        entryIds: request.patterns.filter((p) => sourceIds.includes(p.key)).flatMap((p) => [...p.exampleEntryIds, ...p.exceptionEntryIds]),
      });
    } finally {
      setBusy(false);
      setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 80);
    }
  };

  const chooseStyle = async (s: HelpStyle) => {
    setStyle(s);
    await saveProfile({ ...profile, helpStyle: s });
  };

  return (
    <Screen style={{ paddingTop: 64 }}>
      <Label>Guide</Label>
      <Muted style={{ marginTop: 4 }}>
        {remote ? 'Replies come from an AI service. You see what is sent each time.' : 'Replies are put together on this phone, from the lessons and your own map.'}
      </Muted>

      <FlatList
        ref={listRef}
        data={messages}
        keyExtractor={(m) => m.id}
        style={{ flex: 1, marginTop: space.md }}
        contentContainerStyle={{ gap: space.md, paddingBottom: space.md }}
        ListHeaderComponent={
          <View style={styles.chips}>
            {STYLES.map((s) => <Chip key={s.id} label={s.label} selected={style === s.id} onPress={() => void chooseStyle(s.id)} />)}
          </View>
        }
        ListEmptyComponent={
          <View style={{ gap: space.sm, paddingTop: space.sm }}>
            <Body>Ask about a moment you want to understand.</Body>
            <Muted>For example: “Why do I keep opening my phone after I reply?” The answer will show where it came from.</Muted>
          </View>
        }
        ListFooterComponent={offer ? (
          <View style={[styles.offer, { borderColor: c.line }]}>
            <Muted>Should I remember this for next time?</Muted>
            <Body raw>{offer}</Body>
            <View style={{ flexDirection: 'row', gap: space.lg }}>
              <TextLink label="Yes, remember it" onPress={async () => { await saveFact({ id: `f-${Date.now()}`, text: offer, createdAt: Date.now() }); setOffer(null); }} />
              <TextLink label="No" onPress={() => setOffer(null)} />
              <TextLink label="See what is remembered" onPress={() => router.push('/memory')} />
            </View>
          </View>
        ) : undefined}
        renderItem={({ item }) => {
          const isUser = item.role === 'user';
          const practice = item.sourceIds.map((id) => getPractice(id)).find(Boolean) ?? null;
          const why = openWhy === item.id;
          return (
            <View style={{ gap: space.xs, alignItems: isUser ? 'flex-end' : 'flex-start' }}>
              <View style={[styles.bubble, { backgroundColor: isUser ? c.surface : 'transparent', borderColor: isUser ? 'transparent' : c.line }]}>
                <Body raw={isUser}>{item.content}</Body>
              </View>
              {!isUser && item.sourceIds.length > 0 ? (
                <View style={styles.actions}>
                  <TextLink label={why ? 'Hide sources' : 'Why do you suggest this?'} onPress={() => setOpenWhy(why ? null : item.id)} />
                  {practice ? <TextLink label="Start the practice" onPress={() => router.push(`/practice/${practice.id}`)} /> : null}
                </View>
              ) : null}
              {!isUser && why ? (
                <View style={[styles.sources, { borderColor: c.line }]}>
                  {explainSources(item.sourceIds, derivePatterns(entries, decisions)).map((s) => (
                    <View key={s.id} style={{ gap: 2 }}>
                      <Body raw style={{ fontSize: 14 }}>{s.title}</Body>
                      <Muted raw>{s.detail}</Muted>
                    </View>
                  ))}
                </View>
              ) : null}
            </View>
          );
        }}
      />

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={{ gap: space.sm, paddingBottom: space.md }}>
          <Field accessibilityLabel={t('Your question')} value={input} onChangeText={setInput} placeholder="Ask about a moment…" editable={!busy} />
          <Button label={busy ? 'Thinking…' : 'Send'} disabled={busy || input.trim().length === 0} onPress={ask} />
        </View>
      </KeyboardAvoidingView>
      {preview ? <SendPreview request={preview} facts={facts} before={before} remember={consent.memory} onSend={(r) => void answer(preview, r)} onLocal={() => void answer(preview, null)} onCancel={() => setPreview(null)} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  bubble: { maxWidth: '92%', borderRadius: 16, borderWidth: StyleSheet.hairlineWidth * 2, paddingHorizontal: space.md, paddingVertical: space.sm },
  actions: { flexDirection: 'row', gap: space.lg, paddingLeft: 4, flexWrap: 'wrap' },
  sources: { borderLeftWidth: 2, paddingLeft: space.md, gap: space.sm, maxWidth: '92%' },
  offer: { borderWidth: StyleSheet.hairlineWidth * 2, borderRadius: 14, padding: space.md, gap: space.xs },
});
