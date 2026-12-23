import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, View } from 'react-native';
import { Body, Button, Chip, Field, Label, Muted, Screen, useColors } from '../../components/ui';
import { companionFor } from '../../services/companion-client';
import { explainSources, retrieve } from '../../domain/companion';
import { derivePatterns } from '../../domain/patterns';
import { getPractice } from '../../domain/practices';
import type { ChatMessage, HelpStyle } from '../../domain/types';
import { listMessages, insertMessage } from '../../data/repo';
import { useStore } from '../../state/store';
import { space } from '../../theme';

const STYLES: Array<{ id: HelpStyle; label: string }> = [
  { id: 'gentle', label: 'Gentle' },
  { id: 'direct', label: 'Direct' },
  { id: 'quiet', label: 'Quiet' },
  { id: 'comparative', label: 'Compare' },
];

/**
 * The guide: a conversation grounded in approved lessons and the person's own patterns.
 * Every reply can show its sources, and can start a practice from the reply.
 */
export default function Guide() {
  const db = useSQLiteContext();
  const { profile, entries, decisions, consent, saveProfile, checkCare } = useStore();
  const c = useColors();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [style, setStyle] = useState<HelpStyle>(profile.helpStyle);
  const [openWhy, setOpenWhy] = useState<string | null>(null);
  const listRef = useRef<FlatList<ChatMessage>>(null);

  useEffect(() => {
    void listMessages(db).then(setMessages);
  }, [db]);

  const { provider, remoteReady } = useMemo(() => companionFor(consent), [consent]);

  const send = async () => {
    const question = input.trim();
    if (!question || busy) return;
    // Nobody in danger should be talking to a program. The words stay in the box and go nowhere.
    if (checkCare(question)) return;
    setBusy(true);
    setInput('');
    const now = Date.now();
    const userMsg: ChatMessage = { id: `u-${now}`, role: 'user', content: question, createdAt: now, sourceIds: [], entryIds: [] };
    await insertMessage(db, userMsg);
    setMessages((m) => [...m, userMsg]);

    const { lessons, practices } = retrieve(question);
    const patterns = derivePatterns(entries, decisions);
    const reply = await provider.reply({ question, style, profile, patterns, lessons, practices });
    const companionMsg: ChatMessage = {
      id: `c-${Date.now()}`,
      role: 'companion',
      content: reply.text,
      createdAt: Date.now(),
      sourceIds: reply.sourceIds,
      entryIds: patterns
        .filter((p) => reply.sourceIds.includes(p.key))
        .flatMap((p) => [...p.exampleEntryIds, ...p.exceptionEntryIds]),
    };
    await insertMessage(db, companionMsg);
    setMessages((m) => [...m, companionMsg]);
    setBusy(false);
    setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 80);
  };

  const chooseStyle = async (s: HelpStyle) => {
    setStyle(s);
    await saveProfile({ ...profile, helpStyle: s });
  };

  return (
    <Screen style={{ paddingTop: 64 }}>
      <Label>Guide</Label>
      <Muted style={{ marginTop: 4 }}>
        {remoteReady
          ? 'Replies use the companion service with the context you allowed.'
          : 'Replies are composed on this phone from approved lessons and your own patterns.'}
      </Muted>

      <View style={[styles.chips, { marginTop: space.md }]}>
        {STYLES.map((s) => (
          <Chip key={s.id} label={s.label} selected={style === s.id} onPress={() => void chooseStyle(s.id)} />
        ))}
      </View>

      <FlatList
        ref={listRef}
        data={messages}
        keyExtractor={(m) => m.id}
        style={{ flex: 1, marginTop: space.md }}
        contentContainerStyle={{ gap: space.md, paddingBottom: space.md }}
        ListEmptyComponent={
          <View style={{ gap: space.sm, paddingTop: space.lg }}>
            <Body>Ask about a moment you want to understand.</Body>
            <Muted>For example: “Why do I keep opening my phone after I reply?” The answer will show where it came from.</Muted>
          </View>
        }
        renderItem={({ item }) => {
          const isUser = item.role === 'user';
          const practiceId = item.sourceIds.find((id) => getPractice(id)) ?? null;
          const why = openWhy === item.id;
          return (
            <View style={{ gap: space.xs, alignItems: isUser ? 'flex-end' : 'flex-start' }}>
              <View style={[styles.bubble, { backgroundColor: isUser ? c.surface : 'transparent', borderColor: isUser ? 'transparent' : c.line }]}>
                <Body style={{ color: c.ink }}>{item.content}</Body>
              </View>
              {!isUser ? (
                <View style={styles.actions}>
                  <Pressable accessibilityRole="button" accessibilityLabel="Why do you suggest this?" onPress={() => setOpenWhy(why ? null : item.id)} hitSlop={8}>
                    <Muted style={{ color: c.accent }}>{why ? 'Hide sources' : 'Why do you suggest this?'}</Muted>
                  </Pressable>
                  {practiceId ? (
                    <Pressable accessibilityRole="button" accessibilityLabel={`Start ${getPractice(practiceId)?.title}`} onPress={() => router.push(`/practice/${practiceId}`)} hitSlop={8}>
                      <Muted style={{ color: c.accent }}>Start the practice →</Muted>
                    </Pressable>
                  ) : null}
                </View>
              ) : null}
              {!isUser && why ? (
                <View style={[styles.sources, { borderColor: c.line }]}>
                  {explainSources(item.sourceIds, derivePatterns(entries, decisions)).map((s) => (
                    <View key={s.id} style={{ gap: 2 }}>
                      <Body style={{ fontSize: 14 }}>{s.title}</Body>
                      <Muted>{s.detail}</Muted>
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
          <Field
            accessibilityLabel="Your question"
            value={input}
            onChangeText={setInput}
            placeholder="Ask about a moment…"
            editable={!busy}
          />
          <Button label={busy ? 'Thinking…' : 'Send'} disabled={busy || input.trim().length === 0} onPress={send} />
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  bubble: { maxWidth: '92%', borderRadius: 16, borderWidth: StyleSheet.hairlineWidth * 2, paddingHorizontal: space.md, paddingVertical: space.sm },
  actions: { flexDirection: 'row', gap: space.lg, paddingLeft: 4, flexWrap: 'wrap' },
  sources: { borderLeftWidth: 2, paddingLeft: space.md, gap: space.sm, maxWidth: '92%' },
});
