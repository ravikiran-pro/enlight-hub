import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { entryTitle } from '../domain/entry';
import { getPractice } from '../domain/practices';
import { buildWeeklyReview, compareReviews, noticingWeek, reviewVersion, weekKeyOf } from '../domain/review';
import { formatDay, formatMinute, logicalDayKey } from '../domain/time';
import { t } from '../i18n';
import { useStore } from '../state/store';
import { space } from '../theme';
import { Body, Button, Choice, Heading, Label, Muted, TextLink, useColors } from './ui';
import { useNow } from './useNow';

const CHANGED = [{ id: 'yes', label: 'Yes' }, { id: 'no', label: 'No' }, { id: 'unsure', label: 'Not sure' }] as const;

/**
 * The week, shown either as a plain list or as one pattern. Both use the same
 * moments and suggest the same practice, so only the way of showing differs.
 */
export function WeekReview() {
  const { entries, sessions, decisions, reviews, reminders, saveReviewView } = useStore();
  const now = useNow();
  const today = logicalDayKey(now, reminders.window.startMinute);
  const weekKey = weekKeyOf(today);
  const [version] = useState(() => reviewVersion(reviews, weekKey));
  const review = useMemo(() => buildWeeklyReview({ entries, sessions, decisions, now: now.getTime() }), [entries, sessions, decisions, now]);
  const saved = reviews.find((r) => r.weekKey === weekKey);
  const week = entries.filter((e) => e.createdAt >= now.getTime() - 7 * 86_400_000);
  const practice = review.experimentId ? getPractice(review.experimentId) : undefined;
  const compared = compareReviews(reviews);
  const record = (p: { changed?: (typeof CHANGED)[number]['id'] | null }) =>
    void saveReviewView({ weekKey, version, practiceId: review.experimentId, changed: saved?.changed ?? null, createdAt: now.getTime(), ...p });

  return (
    <View style={{ gap: space.sm }}>
      <Label>This week</Label>
      <Body raw>{t('Moments: {a}. Noticed on your own: {b}. Practices finished: {c}.', { a: review.entryCount, b: review.returnCount, c: review.completedCount })}</Body>
      {!review.pattern ? <Muted raw>{review.note}</Muted> : null}

      {review.pattern && version === 'plain' ? (
        <View style={{ gap: 2 }}>
          {week.slice(0, 7).map((e) => <Muted raw key={e.id}>{formatDay(e.dayKey, today)}: {entryTitle(e)}{e.action && e.situation ? ` → ${e.action}` : ''}</Muted>)}
        </View>
      ) : null}
      {review.pattern && version === 'pattern' ? (
        <View style={{ gap: space.xs }}>
          <Heading raw>{review.pattern.sentence}</Heading>
          <Muted raw>{review.note}</Muted>
          {review.alternativeExplanation ? <Body raw>{t('Another possibility:')} {review.alternativeExplanation}</Body> : null}
        </View>
      ) : null}

      {practice ? (
        <View style={{ gap: space.sm, marginTop: space.xs }}>
          <Button label={practice.title} quiet onPress={() => { record({}); router.push(`/practice/${practice.id}`); }} />
          <Muted>Did seeing the week this way change what you want to try next?</Muted>
          <Choice options={CHANGED} value={saved?.changed ?? null} onChange={(v) => record({ changed: v })} />
        </View>
      ) : null}
      {compared.plain.answered > 0 && compared.pattern.answered > 0 ? (
        <Muted raw>{t('So far, the plain list changed your next step in {a} of {b} weeks, and the pattern in {c} of {d}.', { a: compared.plain.changed, b: compared.plain.answered, c: compared.pattern.changed, d: compared.pattern.answered })}</Muted>
      ) : null}
    </View>
  );
}

/** Seven days of noticing by time of day. Filled: on your own. Open: after a reminder. */
export function NoticingWeek() {
  const { entries, cues, reminders } = useStore();
  const c = useColors();
  const now = useNow();
  const [list, setList] = useState(false);
  const { window } = reminders;
  const days = useMemo(() => noticingWeek({ entries, cues, window, now }), [entries, cues, window, now]);
  const length = Math.max(window.lengthMinute, 1);
  return (
    <View style={{ gap: space.sm }}>
      <Label>When you noticed</Label>
      {list ? (
        days.map((d) => (
          <Muted raw key={d.dayKey}>
            {formatDay(d.dayKey)}: {d.missing ? t('nothing recorded') : d.points.length === 0 ? t('nothing noticed was recorded') : d.points.map((p) => `${formatMinute(window.startMinute + p.minute)} ${p.prompted ? t('after a reminder') : t('on your own')}`).join(', ')}
          </Muted>
        ))
      ) : (
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {days.map((d) => (
            <View key={d.dayKey} style={styles.day}>
              <Muted raw style={{ width: 78, fontSize: 12 }}>{formatDay(d.dayKey)}</Muted>
              <View style={[styles.track, { borderColor: c.line, borderStyle: d.missing ? 'dashed' : 'solid' }]}>
                {d.points.map((p) => (
                  <View key={p.id} style={[styles.point, { left: `${Math.min(97, (p.minute / length) * 97)}%`, borderColor: c.accent, backgroundColor: p.prompted ? c.bg : c.accent }]} />
                ))}
              </View>
            </View>
          ))}
          <View style={[styles.day, { justifyContent: 'space-between', paddingLeft: 78 }]}>
            <Muted raw style={{ fontSize: 12 }}>{formatMinute(window.startMinute)}</Muted>
            <Muted raw style={{ fontSize: 12 }}>{formatMinute(window.startMinute + window.lengthMinute)}</Muted>
          </View>
        </View>
      )}
      <Muted>Filled: on your own. Open: after a reminder. A dashed line means nothing was recorded that day, which is not the same as nothing happening.</Muted>
      <TextLink label={list ? 'Show as a picture' : 'Read as a list'} onPress={() => setList(!list)} />
    </View>
  );
}

const styles = StyleSheet.create({
  day: { flexDirection: 'row', alignItems: 'center', minHeight: 26 },
  track: { flex: 1, height: 0, borderTopWidth: 1.5 },
  point: { position: 'absolute', top: -7, width: 12, height: 12, borderRadius: 6, borderWidth: 2 },
});
