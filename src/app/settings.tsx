import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { Body, Button, Chip, Heading, Label, Muted, Rule, Screen, useColors } from '../components/ui';
import { LESSONS } from '../domain/lessons';
import { formatMinute, planCues } from '../domain/time';
import { exportAll, DEFAULT_CONSENT, DEFAULT_REMINDERS } from '../data/repo';
import { COMPANION_URL } from '../services/companion-client';
import { getPermission, requestPermission, type PermissionState } from '../services/notifications';
import { useStore } from '../state/store';
import { space } from '../theme';
import { useSQLiteContext } from 'expo-sqlite';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

/**
 * Settings: when cues arrive, how the app looks, what leaves the device, and the
 * person's data. Every choice here is stored locally and can be changed at any time.
 */
export default function Settings() {
  const db = useSQLiteContext();
  const store = useStore();
  const c = useColors();
  const { reminders, profile, consent, saveReminders, saveProfile, saveConsent, wipe, setSample, sampleCount } = store;
  const [perm, setPerm] = useState<PermissionState>('undetermined');
  const [status, setStatus] = useState<string | null>(null);

  useEffect(() => {
    void getPermission().then(setPerm);
  }, []);

  const start = reminders.window.startMinute;
  const end = (reminders.window.startMinute + reminders.window.lengthMinute) % 1440;

  const setWindow = (which: 'start' | 'end', delta: number) => {
    const s = which === 'start' ? (start + delta + 1440) % 1440 : start;
    const e = which === 'end' ? (end + delta + 1440) % 1440 : end;
    let length = (e - s + 1440) % 1440;
    if (length < 240) length = 240;
    void saveReminders({ ...reminders, window: { startMinute: s, lengthMinute: length } });
  };

  const preview = planCues({ window: reminders.window, quiet: reminders.quiet, frequency: reminders.frequency, random: () => 0.5 });

  const exportData = async () => {
    try {
      const json = await exportAll(db);
      const file = new File(Paths.cache, `return-export-${Date.now()}.json`);
      file.create({ overwrite: true });
      file.write(json);
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(file.uri, { mimeType: 'application/json', dialogTitle: 'Export your Return data' });
      }
      setStatus('Export ready. It contains everything you recorded and nothing else.');
    } catch {
      setStatus('Export could not be created on this device.');
    }
  };

  const confirmWipe = () => {
    Alert.alert(
      'Delete everything?',
      'This removes all entries, practice history, patterns, chats and settings from this phone. It cannot be undone. Export first if you want a copy.',
      [
        { text: 'Keep my data', style: 'cancel' },
        {
          text: 'Delete everything',
          style: 'destructive',
          onPress: async () => {
            await wipe();
            router.replace('/onboarding');
          },
        },
      ],
    );
  };

  return (
    <Screen style={{ paddingTop: 12 }}>
      <ScrollView contentContainerStyle={{ gap: space.lg, paddingBottom: space.xxl }}>
        <Section title="Daily rhythm">
          <Toggle label="Gentle reminders" value={reminders.enabled} onChange={(v) => void saveReminders({ ...reminders, enabled: v })} />
          <Toggle label="Pause all reminders" value={reminders.pauseAll} onChange={(v) => void saveReminders({ ...reminders, pauseAll: v })} />
          <Stepper label="Day starts" value={formatMinute(start)} onMinus={() => setWindow('start', -30)} onPlus={() => setWindow('start', 30)} />
          <Stepper label="Day ends" value={formatMinute(end)} onMinus={() => setWindow('end', -30)} onPlus={() => setWindow('end', 30)} />
          <Toggle
            label="Quiet hours"
            value={reminders.quiet !== null}
            onChange={(v) =>
              void saveReminders({ ...reminders, quiet: v ? { startMinute: 22 * 60, endMinute: 7 * 60 } : null })
            }
          />
          {reminders.quiet ? (
            <Muted>Quiet from {formatMinute(reminders.quiet.startMinute)} to {formatMinute(reminders.quiet.endMinute)}. Cues never arrive inside quiet hours.</Muted>
          ) : null}
          <View style={styles.chips}>
            {(['few', 'normal', 'often'] as const).map((f) => (
              <Chip key={f} label={f === 'few' ? 'Few' : f === 'normal' ? 'Some' : 'More'} selected={reminders.frequency === f} onPress={() => void saveReminders({ ...reminders, frequency: f })} />
            ))}
          </View>
          <Muted>Next cues: {preview.length ? preview.map(formatMinute).join(', ') : 'none in this window'}. Never more than six in a day.</Muted>
          <Toggle label="Hide details on the lock screen" value={reminders.discreetPreviews} onChange={(v) => void saveReminders({ ...reminders, discreetPreviews: v })} />
          <Toggle label="Vibrate with cues" value={reminders.vibrate} onChange={(v) => void saveReminders({ ...reminders, vibrate: v })} />
          <Muted>
            Notifications: {perm === 'granted' ? 'allowed' : perm === 'denied' ? 'off in system settings' : 'not yet allowed'}.{' '}
            Everything works without them.
          </Muted>
          {perm !== 'granted' && perm !== 'denied' ? (
            <Button label="Allow notifications" quiet onPress={async () => setPerm(await requestPermission())} />
          ) : null}
        </Section>

        <Section title="Appearance">
          <View style={styles.chips}>
            {(['system', 'light', 'dark'] as const).map((m) => (
              <Chip key={m} label={m === 'system' ? 'Match phone' : m === 'light' ? 'Paper' : 'Night'} selected={profile.themeMode === m} onPress={() => void saveProfile({ ...profile, themeMode: m })} />
            ))}
          </View>
          <Toggle label="Haptic feedback" value={profile.hapticsOn} onChange={(v) => void saveProfile({ ...profile, hapticsOn: v })} />
        </Section>

        <Section title="What leaves this phone">
          <Toggle
            label="Allow AI guide replies"
            value={consent.aiSharing}
            onChange={(v) => void saveConsent({ ...consent, aiSharing: v })}
          />
          <Muted>
            When on, only your question, the approved lesson and practice text, and short pattern summaries are sent to the companion service. Journal entries are never sent.{' '}
            {COMPANION_URL ? 'A service is configured.' : 'No service is configured in this build, so replies stay on this phone.'}
          </Muted>
          <Toggle
            label="Remember approved facts for future guidance"
            value={consent.memory}
            onChange={(v) => void saveConsent({ ...consent, memory: v })}
          />
          <Muted>You choose what is remembered and can forget any fact at any time.</Muted>
          <Row label="Phone usage data">
            <Muted>Not available in this build</Muted>
          </Row>
          <Muted>
            Phone usage is not read. To compare time with intentions, record it manually in Replay ▸ Capture ▸ Screen time.
          </Muted>
        </Section>

        <Section title="Your data">
          <Button label="Export everything (JSON)" quiet onPress={exportData} />
          {status ? <Muted accessibilityLiveRegion="polite">{status}</Muted> : null}
          {sampleCount === 0 ? (
            <Button label="Load the sample journey" quiet onPress={() => void setSample(true)} />
          ) : (
            <Button label="Remove the sample journey" quiet onPress={() => void setSample(false)} />
          )}
          <Button label="Delete everything on this phone" quiet onPress={confirmWipe} style={{ borderColor: c.danger }} />
          <Muted>Deleting removes entries, sessions, patterns, chats and settings from this phone.</Muted>
        </Section>

        <Section title="Sources and approach">
          <Muted>Lessons are approved by the Return team. Attributed lessons are paraphrased and link to their source so you can read the original wording.</Muted>
          {LESSONS.filter((l) => l.sourceUrl).map((l) => (
            <View key={l.id} style={{ gap: 2 }}>
              <Body style={{ fontSize: 14 }}>{l.title}</Body>
              <Muted>{l.attribution} · {l.sourceUrl}</Muted>
            </View>
          ))}
        </Section>

        <Rule />
        <Muted>Return is a private practice companion. It is not therapy, medical advice or a spiritual authority. Reminders and the map are tools for your own observation.</Muted>
        <Muted>Defaults: {DEFAULT_REMINDERS.frequency} cues · consent {DEFAULT_CONSENT.aiSharing ? 'on' : 'off'} by default.</Muted>
      </ScrollView>
    </Screen>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: space.md }}>
      <Label>{title}</Label>
      <View style={{ gap: space.md }}>{children}</View>
    </View>
  );
}

function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  const c = useColors();
  return (
    <View style={[styles.row, { borderColor: c.line }]}>
      <Body style={{ flex: 1 }}>{label}</Body>
      <Switch
        accessibilityLabel={label}
        value={value}
        onValueChange={onChange}
        trackColor={{ false: c.line, true: c.accent }}
        thumbColor={c.bg}
      />
    </View>
  );
}

function Stepper({ label, value, onMinus, onPlus }: { label: string; value: string; onMinus: () => void; onPlus: () => void }) {
  const c = useColors();
  return (
    <View style={[styles.row, { borderColor: c.line }]}>
      <Body>{label}</Body>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
        <Pressable accessibilityRole="button" accessibilityLabel={`Earlier, ${label}`} onPress={onMinus} style={styles.stepBtn}>
          <Heading>−</Heading>
        </Pressable>
        <Body style={{ minWidth: 56, textAlign: 'center', fontVariant: ['tabular-nums'] }}>{value}</Body>
        <Pressable accessibilityRole="button" accessibilityLabel={`Later, ${label}`} onPress={onPlus} style={styles.stepBtn}>
          <Heading>+</Heading>
        </Pressable>
      </View>
    </View>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  const c = useColors();
  return (
    <View style={[styles.row, { borderColor: c.line }]}>
      <Body>{label}</Body>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: space.sm, minHeight: 48, gap: space.md },
  stepBtn: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
});
