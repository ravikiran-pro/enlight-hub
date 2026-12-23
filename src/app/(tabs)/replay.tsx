import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Body, Button, Chip, Display, Heading, Label, Muted, Rule, Screen, useColors } from '../../components/ui';
import { deriveTags } from '../../domain/patterns';
import { entryTitle } from '../../domain/entry';
import type { Entry } from '../../domain/types';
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
  const { entries, removeEntry, setSample, sampleCount } = useStore();
  const c = useColors();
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

  const confirmDelete = (e: Entry) => {
    Alert.alert('Delete this moment?', 'It will be removed from your map, counts and reviews. This cannot be undone.', [
      { text: 'Keep', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => void removeEntry(e.id) },
    ]);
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
            <Label style={{ color: c.muted }}>{day}</Label>
            {list.map((e) => {
              const isOpen = open === e.id;
              const tags = e.tags.length ? e.tags : deriveTags([e.situation, e.action, e.consequence].join(' '));
              return (
                <Pressable
                  key={e.id}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: isOpen }}
                  accessibilityLabel={`${KIND_LABEL[e.kind]}: ${e.situation || e.action || 'no details'}`}
                  onPress={() => setOpen(isOpen ? null : e.id)}
                  style={[styles.entry, { borderColor: c.line }]}
                >
                  <Muted>{KIND_LABEL[e.kind]}{e.planned ? ' · planned' : ''}{e.sample ? ' · sample' : ''}</Muted>
                  <Body>{entryTitle(e)}</Body>
                  {e.action && e.situation ? <Muted>{e.action}</Muted> : null}
                  {e.consequence ? <Muted>Then: {e.consequence}</Muted> : null}
                  {isOpen ? (
                    <View style={{ gap: space.sm, marginTop: space.sm }}>
                      {e.feeling ? <Muted>Felt: {e.feeling}</Muted> : null}
                      {e.thought ? <Muted>Thought: {e.thought}</Muted> : null}
                      {e.intention ? <Muted>Intention: {e.intention}</Muted> : null}
                      {tags.length ? <Muted>Themes noticed: {tags.join(', ')}</Muted> : null}
                      <Rate entry={e} />
                      <Pressable accessibilityRole="button" accessibilityLabel="Delete this moment" onPress={() => confirmDelete(e)} style={{ alignSelf: 'flex-start', paddingVertical: 8 }}>
                        <Muted style={{ color: c.danger }}>Delete</Muted>
                      </Pressable>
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
