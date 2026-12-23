import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import Svg, { Circle, G, Path, Text as SvgText } from 'react-native-svg';
import { Body, Button, Chip, Choice, Display, Field, Heading, Label, Muted, Rule, Screen, TextLink, useColors } from '../../components/ui';
import { NoticingWeek, WeekReview } from '../../components/WeekReview';
import { t } from '../../i18n';
import { FIRST_MOMENTS, derivePatterns, experimentFor, labelOf, rejectedPatternKeys, type PatternCard } from '../../domain/patterns';
import { getPractice } from '../../domain/practices';
import { entryTitle } from '../../domain/entry';
import type { Entry, LinkStatus, PatternDecision } from '../../domain/types';
import { formatDay } from '../../domain/time';
import { useStore } from '../../state/store';
import { space } from '../../theme';

const STATUS = [{ id: 'confirmed', label: 'Fits' }, { id: 'unclear', label: 'Unclear' }, { id: 'rejected', label: 'Not this' }] as const;

type View_ = 'patterns' | 'graph' | 'timeline';

/**
 * My map. Connections are derived from the person's own entries on every read.
 * Each claim opens its evidence and exceptions, and the person decides whether it
 * stays. Rejected connections are excluded from later advice.
 */
export default function MyMap() {
  const { entries, decisions, decide } = useStore();
  const c = useColors();
  const [mode, setMode] = useState<View_>('patterns');

  const cards = useMemo(() => derivePatterns(entries, decisions), [entries, decisions]);
  const rejected = rejectedPatternKeys(decisions);

  return (
    <Screen style={{ paddingTop: 64 }}>
      <ScrollView contentContainerStyle={{ gap: space.lg, paddingBottom: space.xxl }}>
        <Label>My map</Label>
        <Display>How moments connect.</Display>

        <View style={styles.chips}>
          <Chip label="Patterns" selected={mode === 'patterns'} onPress={() => setMode('patterns')} />
          <Chip label="Graph" selected={mode === 'graph'} onPress={() => setMode('graph')} />
          <Chip label="Timeline" selected={mode === 'timeline'} onPress={() => setMode('timeline')} />
        </View>

        {mode === 'patterns' ? (
          <>
            <WeekReview />
            <Rule />
          </>
        ) : null}

        {entries.length === 0 ? (
          <Body style={{ color: c.muted }}>Your map appears as you record moments. Nothing is inferred before you have at least two similar ones.</Body>
        ) : null}

        {mode === 'patterns' && (
          <View style={{ gap: space.lg }}>
            {cards.length === 0 && entries.length > 0 ? (
              <Body style={{ color: c.muted }}>No repeated connection yet. Record a second similar moment and it will appear here with its evidence.</Body>
            ) : null}
            {cards.map((card) => (
              <PatternCardView key={card.key} card={card} entries={entries} onDecide={(d) => void decide(card.key, d)} />
            ))}
          </View>
        )}

        {mode === 'graph' && <GraphView cards={cards} entries={entries} />}

        {mode === 'timeline' && (
          <View style={{ gap: space.xl }}>
            <NoticingWeek />
            <Timeline entries={entries} cards={cards} />
          </View>
        )}

        {rejected.length > 0 ? (
          <View style={{ gap: space.sm }}>
            <Rule />
            <Label style={{ color: c.muted }}>Set aside</Label>
            <Muted>These connections were rejected. They are not used in advice. You can bring one back.</Muted>
            {rejected.map((key) => (
              <Pressable key={key} accessibilityRole="button" accessibilityLabel={`Restore ${key}`} onPress={() => void decide(key, { status: 'suggested' })} style={{ paddingVertical: 6 }}>
                <Body raw style={{ color: c.accent }}>{t('Bring back')}: {key.split('->').map(labelOf).join(' → ')}</Body>
              </Pressable>
            ))}
          </View>
        ) : null}
      </ScrollView>
    </Screen>
  );
}

function PatternCardView({ card, entries, onDecide }: { card: PatternCard; entries: Entry[]; onDecide: (d: Partial<PatternDecision>) => void }) {
  const c = useColors();
  const { decisions } = useStore();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [picking, setPicking] = useState(false);
  const mine = decisions.find((d) => d.key === card.key);
  const [wording, setWording] = useState(mine?.wording ?? '');
  const byId = (ids: string[]) => entries.filter((e) => ids.includes(e.id));
  const exceptions = byId(card.exceptionEntryIds);
  const planned = byId(card.plannedEntryIds);
  const candidates = entries.filter((e) => !e.deleted && e.kind !== 'screen_time' && !card.exceptionEntryIds.includes(e.id)).slice(0, 12);
  const line = (e: Entry) => `${formatDay(e.dayKey)}: ${entryTitle(e)}${e.action && e.situation ? ` → ${e.action}` : ''}`;

  return (
    <View style={[styles.card, { borderColor: card.status === 'confirmed' ? c.accent : c.line, borderStyle: card.status === 'confirmed' ? 'solid' : 'dashed' }]}>
      <View style={styles.rowBetween}>
        <Label style={{ color: statusColor(card.status, c) }}>{card.reworded ? 'In your words' : statusLabel(card.status)}</Label>
        <Muted raw>{t('{a} of {b}', { a: card.matchCount, b: card.contextCount })}</Muted>
      </View>
      {card.reworded ? null : <Heading raw>{labelOf(card.context)} → {labelOf(card.behaviour)}</Heading>}
      <Body raw>{card.sentence}</Body>
      <TextLink label={open ? 'Hide the moments' : 'Show the moments behind it'} onPress={() => setOpen(!open)} />
      {open ? (
        <View style={{ gap: space.md }}>
          <View style={{ gap: 2 }}>
            <Label>Recorded</Label>
            {byId(card.exampleEntryIds).map((e) => <Muted raw key={e.id}>{line(e)}</Muted>)}
          </View>
          <View style={{ gap: 2 }}>
            <Label>Exceptions</Label>
            {exceptions.length === 0 ? <Muted>None yet. Was there a time it went differently?</Muted> : exceptions.map((e) => <Muted raw key={e.id}>{line(e)}</Muted>)}
            <TextLink label={picking ? 'Done' : 'Add an exception'} onPress={() => setPicking(!picking)} />
            {picking ? candidates.map((e) => (
              <Pressable key={e.id} accessibilityRole="button" onPress={() => onDecide({ exceptionIds: [...(mine?.exceptionIds ?? []), e.id] })} style={{ minHeight: 44, justifyContent: 'center' }}>
                <Body raw style={{ fontSize: 14, color: c.accent }}>+ {line(e)}</Body>
              </Pressable>
            )) : null}
            {mine?.exceptionIds.length ? <TextLink label="Remove the exceptions I added" onPress={() => onDecide({ exceptionIds: [] })} /> : null}
          </View>
          {planned.length > 0 ? (
            <View style={{ gap: 2 }}>
              <Label>Chosen on purpose, not counted</Label>
              {planned.map((e) => <Muted raw key={e.id}>{line(e)}</Muted>)}
            </View>
          ) : null}
        </View>
      ) : null}

      <Choice options={STATUS} value={card.status === 'suggested' ? null : card.status} onChange={(v) => v && onDecide({ status: v })} />
      <TextLink label={editing ? 'Close' : 'Put it in my own words'} onPress={() => setEditing(!editing)} />
      {editing ? (
        <View style={{ gap: space.md }}>
          <Field value={wording} onChangeText={setWording} placeholder="I reach for the phone when the next step is unclear" />
          <View style={{ gap: space.sm }}>
            <Muted>Where does it really start?</Muted>
            <Choice options={FIRST_MOMENTS} value={card.firstMoment} clearable onChange={(v) => onDecide({ firstMoment: v })} />
          </View>
          <Button label="Save my words" quiet onPress={() => { onDecide({ wording: wording.trim(), status: wording.trim() ? 'confirmed' : card.status }); setEditing(false); }} />
        </View>
      ) : null}
      <Button label={getPractice(experimentFor(card))?.title ?? 'Try something different'} quiet onPress={() => router.push(`/practice/${experimentFor(card)}`)} />
    </View>
  );
}

function GraphView({ cards, entries }: { cards: PatternCard[]; entries: Entry[] }) {
  const c = useColors();
  const { width } = useWindowDimensions();
  const [selected, setSelected] = useState<string | null>(null);
  const contexts = Array.from(new Set(cards.map((x) => x.context)));
  const behaviours = Array.from(new Set(cards.map((x) => x.behaviour)));
  const height = Math.max(220, Math.max(contexts.length, behaviours.length) * 64 + 40);
  const w = Math.max(280, width - space.md * 2);
  const leftX = 84;
  const rightX = w - 84;
  const posL = (i: number) => ({ x: leftX, y: 36 + i * ((height - 60) / Math.max(1, contexts.length - 1 || 1)) });
  const posR = (i: number) => ({ x: rightX, y: 36 + i * ((height - 60) / Math.max(1, behaviours.length - 1 || 1)) });
  const maxMatch = Math.max(1, ...cards.map((x) => x.matchCount));

  const selectedEntries = selected
    ? entries.filter((e) => !e.deleted && (cards.some((k) => k.context === selected && k.exampleEntryIds.includes(e.id)) || cards.some((k) => k.behaviour === selected && k.exampleEntryIds.includes(e.id))))
    : [];

  if (cards.length === 0) return <Muted>The graph appears once a connection has at least two supporting moments.</Muted>;

  return (
    <View style={{ gap: space.md }}>
      <Svg width={w} height={height} accessibilityLabel="Connections between situations and responses">
        {cards.map((card) => {
          const a = posL(contexts.indexOf(card.context));
          const b = posR(behaviours.indexOf(card.behaviour));
          const mid = (a.x + b.x) / 2;
          const stroke = card.status === 'confirmed' ? c.accent : card.status === 'unclear' ? c.muted : c.calm;
          const dim = selected && selected !== card.context && selected !== card.behaviour;
          return (
            <Path
              key={card.key}
              d={`M ${a.x} ${a.y} C ${mid} ${a.y}, ${mid} ${b.y}, ${b.x} ${b.y}`}
              stroke={stroke}
              strokeWidth={1.5 + (3.5 * card.matchCount) / maxMatch}
              strokeDasharray={card.status === 'confirmed' ? undefined : '5 5'}
              fill="none"
              opacity={dim ? 0.15 : 0.85}
            />
          );
        })}
        {contexts.map((ctx, i) => {
          const p = posL(i);
          const on = selected === ctx;
          return (
            <G key={`c-${ctx}`} onPress={() => setSelected(on ? null : ctx)}>
              <Circle cx={p.x} cy={p.y} r={on ? 9 : 7} fill={c.bg} stroke={c.ink} strokeWidth={1.5} />
              <SvgText x={p.x - 16} y={p.y + 4} fontSize={13} fill={c.ink} textAnchor="end">{labelOf(ctx)}</SvgText>
            </G>
          );
        })}
        {behaviours.map((beh, i) => {
          const p = posR(i);
          const on = selected === beh;
          return (
            <G key={`b-${beh}`} onPress={() => setSelected(on ? null : beh)}>
              <Circle cx={p.x} cy={p.y} r={on ? 9 : 7} fill={c.accent} />
              <SvgText x={p.x + 16} y={p.y + 4} fontSize={13} fill={c.ink} textAnchor="start">{labelOf(beh)}</SvgText>
            </G>
          );
        })}
      </Svg>
      <Muted>Left: what came before. Right: what followed. A thicker line appeared more often. A dashed line is only a suggestion, and a solid one is confirmed by you.</Muted>
      {cards.map((k) => <Muted raw key={k.key}>{labelOf(k.context)} → {labelOf(k.behaviour)}: {t('{a} of {b}', { a: k.matchCount, b: k.contextCount })}</Muted>)}
      {selected ? (
        <View style={{ gap: space.xs }}>
          <Label>{labelOf(selected)}</Label>
          {selectedEntries.length === 0 ? <Muted>No entries for this label.</Muted> : selectedEntries.map((e) => (
            <Muted raw key={e.id}>{formatDay(e.dayKey)}: {entryTitle(e)}</Muted>
          ))}
        </View>
      ) : null}
    </View>
  );
}

function Timeline({ entries, cards }: { entries: Entry[]; cards: PatternCard[] }) {
  const c = useColors();
  const exceptionIds = new Set(cards.flatMap((x) => x.exceptionEntryIds));
  const exampleIds = new Set(cards.flatMap((x) => x.exampleEntryIds));
  const ordered = [...entries].sort((a, b) => a.createdAt - b.createdAt);
  return (
    <View style={{ gap: space.md }}>
      <Muted>Oldest first. The same moments as the patterns, in order, so you can judge them yourself.</Muted>
      {ordered.map((e) => (
        <View key={e.id} style={[styles.timelineRow, { borderLeftColor: exampleIds.has(e.id) ? c.accent : c.line }]}>
          <Muted>{formatDay(e.dayKey)}{exceptionIds.has(e.id) ? ` · ${t('exception')}` : exampleIds.has(e.id) ? ` · ${t('in a pattern')}` : ''}{e.planned ? ` · ${t('planned')}` : ''}</Muted>
          <Body raw>{entryTitle(e)}</Body>
          {e.action && e.situation ? <Muted raw>{e.action}</Muted> : null}
        </View>
      ))}
    </View>
  );
}

function statusLabel(s: LinkStatus): string {
  switch (s) {
    case 'confirmed': return 'Confirmed by you';
    case 'unclear': return 'Unclear';
    case 'rejected': return 'Not this';
    default: return 'Suggested';
  }
}

function statusColor(s: LinkStatus, c: ReturnType<typeof useColors>): string {
  return s === 'confirmed' ? c.accent : s === 'unclear' ? c.muted : c.calm;
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  card: { borderWidth: 1.5, borderRadius: 14, padding: space.md, gap: space.sm },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  timelineRow: { borderLeftWidth: 2, paddingLeft: space.md, gap: 2, paddingVertical: space.xs },
});
