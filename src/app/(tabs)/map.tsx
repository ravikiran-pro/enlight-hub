import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import Svg, { Circle, G, Path, Text as SvgText } from 'react-native-svg';
import { Body, Button, Chip, Display, Heading, Label, Muted, Rule, Screen, useColors } from '../../components/ui';
import { explainSources } from '../../domain/companion';
import { buildWeeklyReview } from '../../domain/review';
import { derivePatterns, experimentFor, labelOf, rejectedPatternKeys, type PatternCard } from '../../domain/patterns';
import { getPractice } from '../../domain/practices';
import { entryTitle } from '../../domain/entry';
import type { Entry, LinkStatus } from '../../domain/types';
import { formatDay } from '../../domain/time';
import { useStore } from '../../state/store';
import { space } from '../../theme';

type View_ = 'patterns' | 'graph' | 'timeline';

/**
 * My map. Connections are derived from the person's own entries on every read.
 * Each claim opens its evidence and exceptions, and the person decides whether it
 * stays. Rejected connections are excluded from later advice.
 */
export default function MyMap() {
  const { entries, decisions, sessions, decide } = useStore();
  const c = useColors();
  const [mode, setMode] = useState<View_>('patterns');

  const cards = useMemo(() => derivePatterns(entries, decisions), [entries, decisions]);
  const review = useMemo(() => buildWeeklyReview({ entries, sessions, decisions, now: Date.now() }), [entries, decisions, sessions]);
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

        <WeeklyReviewCard review={review} />
        <Rule />

        {entries.length === 0 ? (
          <Body style={{ color: c.muted }}>Your map appears as you record moments. Nothing is inferred before you have at least two similar ones.</Body>
        ) : null}

        {mode === 'patterns' && (
          <View style={{ gap: space.lg }}>
            {cards.length === 0 && entries.length > 0 ? (
              <Body style={{ color: c.muted }}>No repeated connection yet. Record a second similar moment and it will appear here with its evidence.</Body>
            ) : null}
            {cards.map((card) => (
              <PatternCardView key={card.key} card={card} entries={entries} onDecide={(s) => decide(card.key, s)} />
            ))}
          </View>
        )}

        {mode === 'graph' && <GraphView cards={cards} entries={entries} />}

        {mode === 'timeline' && <Timeline entries={entries} cards={cards} />}

        {rejected.length > 0 ? (
          <View style={{ gap: space.sm }}>
            <Rule />
            <Label style={{ color: c.muted }}>Set aside</Label>
            <Muted>These connections were rejected. They are not used in advice. You can bring one back.</Muted>
            {rejected.map((key) => (
              <Pressable key={key} accessibilityRole="button" accessibilityLabel={`Restore ${key}`} onPress={() => decide(key, 'suggested')} style={{ paddingVertical: 6 }}>
                <Body style={{ color: c.accent }}>Restore: {key.replace('->', ' → ')}</Body>
              </Pressable>
            ))}
          </View>
        ) : null}
      </ScrollView>
    </Screen>
  );
}

function WeeklyReviewCard({ review }: { review: ReturnType<typeof buildWeeklyReview> }) {
  const c = useColors();
  const exception = review.exceptionEntryId ? review.exceptionEntryId : null;
  return (
    <View style={{ gap: space.sm }}>
      <Label>This week</Label>
      <Body>
        {review.entryCount} {review.entryCount === 1 ? 'moment' : 'moments'} recorded · {review.returnCount} noticed on your own · {review.completedCount} practices finished
      </Body>
      <Muted>{review.note}</Muted>
      {review.pattern ? (
        <View style={{ gap: space.xs, marginTop: space.xs }}>
          <Heading>{review.pattern.sentence}</Heading>
          {review.alternativeExplanation ? <Body style={{ color: c.muted }}>Another possibility: {review.alternativeExplanation}</Body> : null}
          {exception ? <Muted>One exception is in your timeline. Look for it before you accept the pattern.</Muted> : null}
          {review.experimentId ? (
            <Button label={`Try: ${getPractice(review.experimentId)?.title ?? 'next experiment'}`} quiet onPress={() => router.push(`/practice/${review.experimentId}`)} />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

function PatternCardView({ card, entries, onDecide }: { card: PatternCard; entries: Entry[]; onDecide: (s: LinkStatus) => void }) {
  const c = useColors();
  const [open, setOpen] = useState(false);
  const examples = entries.filter((e) => card.exampleEntryIds.includes(e.id));
  const exceptions = entries.filter((e) => card.exceptionEntryIds.includes(e.id));
  const experiment = experimentFor(card);
  const why = explainSources([card.key], [card]);

  return (
    <View style={[styles.card, { borderColor: c.line }]}>
      <View style={styles.rowBetween}>
        <Label style={{ color: statusColor(card.status, c) }}>{statusLabel(card.status)}</Label>
        <Muted>{card.matchCount} of {card.contextCount}</Muted>
      </View>
      <Heading>{labelOf(card.context)} → {labelOf(card.behaviour)}</Heading>
      <Body style={{ color: c.muted }}>{card.sentence}</Body>

      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel="Show evidence and exceptions" onPress={() => setOpen(!open)} hitSlop={8}>
        <Muted style={{ color: c.accent }}>{open ? 'Hide evidence' : 'Show evidence and exceptions'}</Muted>
      </Pressable>

      {open ? (
        <View style={{ gap: space.md }}>
          <View style={{ gap: space.xs }}>
            <Label>Observed</Label>
            {examples.map((e) => (
              <Muted key={e.id}>· {formatDay(e.dayKey)}: {e.situation || e.action}{e.action && e.situation ? ` — ${e.action}` : ''}</Muted>
            ))}
          </View>
          <View style={{ gap: space.xs }}>
            <Label>Exceptions</Label>
            {exceptions.length === 0 ? <Muted>None recorded yet.</Muted> : exceptions.map((e) => (
              <Muted key={e.id}>· {formatDay(e.dayKey)}: {e.situation || e.action}</Muted>
            ))}
          </View>
          <View style={{ gap: space.xs }}>
            <Label>Why this is shown</Label>
            {why.map((w) => <Muted key={w.id}>{w.detail}</Muted>)}
          </View>
        </View>
      ) : null}

      <View style={styles.chips}>
        <Chip label="Confirmed" selected={card.status === 'confirmed'} onPress={() => onDecide('confirmed')} />
        <Chip label="Unclear" selected={card.status === 'unclear'} onPress={() => onDecide('unclear')} />
        <Chip label="Not this" selected={false} onPress={() => onDecide('rejected')} />
      </View>
      <Button label="Try a changed experiment" quiet onPress={() => router.push(`/practice/${experiment}`)} />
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
              strokeDasharray={card.status === 'unclear' ? '4 4' : undefined}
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
      <Muted>Left: what came before. Right: what followed. Thicker lines appeared more often. Tap a label to see its entries.</Muted>
      {selected ? (
        <View style={{ gap: space.xs }}>
          <Label>{labelOf(selected)}</Label>
          {selectedEntries.length === 0 ? <Muted>No entries for this label.</Muted> : selectedEntries.map((e) => (
            <Muted key={e.id}>· {formatDay(e.dayKey)}: {e.situation || e.action}</Muted>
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
          <Muted>{formatDay(e.dayKey)}{exceptionIds.has(e.id) ? ' · exception' : exampleIds.has(e.id) ? ' · pattern' : ''}</Muted>
          <Body>{entryTitle(e)}</Body>
          {e.action && e.situation ? <Muted>{e.action}</Muted> : null}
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
  card: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: space.md, gap: space.sm },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  timelineRow: { borderLeftWidth: 2, paddingLeft: space.md, gap: 2, paddingVertical: space.xs },
});
