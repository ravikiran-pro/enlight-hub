import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Body, Button, Chip, Display, Heading, Label, Muted, Rule, Screen, TextLink, useColors } from '../../components/ui';
import { VoiceList } from '../../components/VoiceNotes';
import { useNow } from '../../components/useNow';
import { useConfirm } from '../../components/Confirm';
import { FollowUpQuestion } from '../../components/FollowUpQuestion';
import { answerFollowUp, nextQuestion, NEXT_STEP_OPTIONS, NOTICED_OPTIONS } from '../../domain/followup';
import { labelOf, themesOf } from '../../domain/patterns';
import { t } from '../../i18n';
import { PART_LABEL, entryTitle, orderedParts } from '../../domain/entry';
import type { Entry } from '../../domain/types';
import { formatDay, logicalDayKey } from '../../domain/time';
import { useStore } from '../../state/store';
import { space } from '../../theme';
import { updateEntryRatings } from '../../data/repo';
import { useSQLiteContext } from 'expo-sqlite';

const KIND_LABEL: Record<Entry['kind'], string> = {
  incident: 'Moment',
  return: 'Noticed',
  daily: 'Practice',
  screen_time: 'Manual log',
};

/**
 * Replay: a timeline of what was recorded, newest first. Every entry can be
 * opened, rated, and deleted. Deleting removes it from the map and every count.
 */
export default function Replay() {
  const { entries, removeEntry, updateEntry, setSample, sampleCount, reminders, voices } = useStore();
  const c = useColors();
  const at = useNow();
  const todayKey = logicalDayKey(at, reminders.window.startMinute);
  const confirm = useConfirm();
  const [open, setOpen] = useState<string | null>(null);

  const byDay = useMemo(() => {
    const groups = new Map<string, Entry[]>();
    for (const e of entries) {
      const list = groups.get(e.dayKey) ?? [];
      list.push(e);
      groups.set(e.dayKey, list);
    }
    return Array.from(groups.entries());
  }, [entries]);

  const confirmDelete = async (e: Entry) => {
    const yes = await confirm({ title: 'Delete this moment?', message: 'It will be removed from your map, counts and reviews. This cannot be undone.', yes: 'Delete', no: 'Keep', danger: true });
    if (yes) await removeEntry(e.id);
  };

  return (
    <Screen style={{ paddingTop: 64 }}>
      <ScrollView contentContainerStyle={{ gap: space.lg, paddingBottom: space.xxl }}>
        <Label>Replay</Label>
        <Display>What happened, in order.</Display>

        <Button label="Capture a moment" onPress={() => router.push('/capture')} />

        {entries.length === 0 ? (
          <View style={{ gap: space.sm }}>
            <Body>Nothing here yet. A single short entry after a moment that interests you is enough to begin.</Body>
          </View>
        ) : null}

        {byDay.map(([day, list]) => (
          <View key={day} style={{ gap: space.sm }}>
            <Label raw style={{ color: c.muted }}>{formatDay(day, todayKey)}</Label>
            {list.map((e) => {
              const isOpen = open === e.id;
              const tags = themesOf(e);
              const question = isOpen ? nextQuestion(e) : null;
              return (
                <Pressable
                  key={e.id}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: isOpen }}
                  accessibilityLabel={`${t(KIND_LABEL[e.kind])}: ${entryTitle(e)}`}
                  onPress={() => setOpen(isOpen ? null : e.id)}
                  style={[styles.entry, { borderColor: c.line }]}
                >
                  <Muted raw>{t(KIND_LABEL[e.kind])}{voices.some((v) => v.entryId === e.id) ? ` · ${t('voice note')}` : ''}{e.planned ? ` · ${t('planned')}` : ''}{e.sample ? ` · ${t('sample')}` : ''}</Muted>
                  <Body raw>{entryTitle(e)}</Body>
                  {e.action && e.situation ? <Muted raw>{e.action}</Muted> : null}
                  {e.consequence ? <Muted raw>{t('Then')}: {e.consequence}</Muted> : null}
                  {isOpen ? (
                    <View style={{ gap: space.sm, marginTop: space.sm }}>
                      {orderedParts(e).filter((p) => e[p] && p !== 'situation' && p !== 'action' && p !== 'consequence').map((p) => (
                        <Muted raw key={p}>{t(PART_LABEL[p])}: {e[p]}</Muted>
                      ))}
                      {e.nextStep ? <Muted raw>{t('Next')}: {t(NEXT_STEP_OPTIONS.find((o) => o.id === e.nextStep)?.label ?? '')}{e.nextPlace ? ` · ${e.nextPlace}` : ''}</Muted> : null}
                      {e.noticedWhen ? <Muted raw>{t('Noticed')}: {t(NOTICED_OPTIONS.find((o) => o.id === e.noticedWhen)?.label ?? 'Not sure')}</Muted> : null}
                      {tags.length ? <Muted raw>{t('Themes')}: {tags.map(labelOf).join(', ')}</Muted> : null}
                      {question ? <FollowUpQuestion key={question.field} followUp={question} onAnswer={(v) => void updateEntry(answerFollowUp(e, question.field, v))} /> : null}
                      <VoiceList entryId={e.id} />
                      <Rate entry={e} />
                      <View style={{ flexDirection: 'row', gap: space.lg }}>
                        <TextLink label="Change" onPress={() => router.push(`/capture?id=${encodeURIComponent(e.id)}`)} />
                        <TextLink label="Delete" danger onPress={() => void confirmDelete(e)} />
                      </View>
                    </View>
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        ))}

        <Rule />
        {sampleCount === 0 ? (
          <View style={{ gap: space.sm }}>
            <Heading>Try a sample journey</Heading>
            <Muted>Five fictional entries show how a map forms. Your own profile stays empty, and you can remove the sample in one step.</Muted>
            <Button label="Load the sample journey" quiet onPress={() => void setSample(true)} />
          </View>
        ) : (
          <View style={{ gap: space.sm }}>
            <Muted>{sampleCount} sample entries are loaded.</Muted>
            <Button label="Remove the sample journey" quiet onPress={() => void setSample(false)} />
          </View>
        )}
      </ScrollView>
    </Screen>
  );
}

function Rate({ entry }: { entry: Entry }) {
  const db = useSQLiteContext();
  const { reload } = useStore();
  const useful = entry.usefulness;
  const difficult = entry.difficulty;
  const setRating = async (field: 'usefulness' | 'difficulty', v: number) => {
    await updateEntryRatings(db, entry.id, field === 'usefulness' ? v : useful, field === 'difficulty' ? v : difficult);
    await reload();
  };
  return (
    <View style={{ gap: space.xs }}>
      <Muted>How useful was it?</Muted>
      <View style={styles.chips}>
        {[1, 2, 3, 4, 5].map((n) => (
          <Chip key={`u${n}`} label={String(n)} selected={useful === n} onPress={() => void setRating('usefulness', n)} />
        ))}
      </View>
      <Muted>How difficult?</Muted>
      <View style={styles.chips}>
        {[1, 2, 3, 4, 5].map((n) => (
          <Chip key={`d${n}`} label={String(n)} selected={difficult === n} onPress={() => void setRating('difficulty', n)} />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  entry: { borderWidth: StyleSheet.hairlineWidth * 2, borderRadius: 14, padding: space.md, gap: 4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
});
