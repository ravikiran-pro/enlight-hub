import { File, Paths } from 'expo-file-system';
import { router } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { useSQLiteContext } from 'expo-sqlite';
import React, { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useConfirm } from '../components/Confirm';
import { Rhythm } from '../components/Rhythm';
import { Toggle } from '../components/controls';
import { Button, Choice, Muted, Rule, Screen, Section, TextLink, useColors } from '../components/ui';
import { exportAll } from '../data/repo';
import { cueLimit } from '../domain/experiments';
import { logicalDayKey } from '../domain/time';
import { LESSONS, isApproved } from '../domain/lessons';
import { t } from '../i18n';
import { COMPANION_URL } from '../services/companion-client';
import { useStore } from '../state/store';
import { space } from '../theme';

const THEMES = [{ id: 'system', label: 'Match phone' }, { id: 'light', label: 'Paper' }, { id: 'dark', label: 'Night' }] as const;

/**
 * Settings: when cues arrive, how the app looks, what leaves the device, and the
 * person's data. Every choice here is stored locally and can be changed at any time.
 */
export default function Settings() {
  const db = useSQLiteContext();
  const c = useColors();
  const { reminders, profile, consent, saveReminders, saveProfile, saveConsent, wipe, setSample, sampleCount, experiment } = useStore();
  const limit = cueLimit(experiment, logicalDayKey(new Date(), reminders.window.startMinute));
  const confirm = useConfirm();
  const waiting = LESSONS.filter((l) => !isApproved(l)).length;
  const [status, setStatus] = useState<string | null>(null);

  const exportData = async () => {
    try {
      const file = new File(Paths.cache, `return-export-${Date.now()}.json`);
      file.create({ overwrite: true });
      file.write(await exportAll(db));
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(file.uri, { mimeType: 'application/json', dialogTitle: t('Export your Return data') });
      }
      setStatus('Export ready. It contains your profile, settings, moments, practices, map decisions and chats.');
    } catch {
      setStatus('Export could not be created on this device.');
    }
  };

  const confirmWipe = async () => {
    const yes = await confirm({
      title: 'Delete everything?',
      message: 'This removes all moments, practice history, patterns, chats and settings from this phone. It cannot be undone. Export first if you want a copy.',
      yes: 'Delete everything',
      no: 'Keep my data',
      danger: true,
    });
    if (!yes) return;
    await wipe();
    router.replace('/onboarding');
  };

  return (
    <Screen style={{ paddingTop: 12 }}>
      <ScrollView contentContainerStyle={{ gap: space.xl, paddingBottom: space.xxl }}>
        <Section title="Daily rhythm">
          <Rhythm value={reminders} onChange={(r) => void saveReminders(r)} dailyLimit={limit} />
          {limit !== undefined ? (
            <View style={{ gap: space.xs }}>
              <Muted raw>{limit === 0 ? t('Your experiment is holding daytime cues back today.') : t('Your experiment allows at most {n} cues a day right now.', { n: limit })}</Muted>
              <TextLink label="Open the experiment" onPress={() => router.push('/experiment')} />
            </View>
          ) : null}
        </Section>

        <Section title="Appearance">
          <Choice options={THEMES} value={profile.themeMode} onChange={(m) => m && void saveProfile({ ...profile, themeMode: m })} />
          <Toggle label="Haptic feedback" value={profile.hapticsOn} onChange={(v) => void saveProfile({ ...profile, hapticsOn: v })} />
        </Section>

        <Section title="What leaves this phone">
          <Toggle label="Allow AI guide replies" value={consent.aiSharing} onChange={(v) => void saveConsent({ ...consent, aiSharing: v })} />
          <Muted>When on, only your question and the lesson and practice text are sent to the companion service. Moments and patterns are never sent.</Muted>
          <Muted>{COMPANION_URL ? 'A service is configured.' : 'No service is configured in this build, so replies stay on this phone.'}</Muted>
          <Muted>Phone usage is not read. To compare time with what you intended, type it in yourself in Replay.</Muted>
        </Section>

        <Section title="Your data">
          <Button label="Export everything" quiet onPress={exportData} />
          {status ? <Muted accessibilityLiveRegion="polite">{status}</Muted> : null}
          <Button label={sampleCount === 0 ? 'Load the sample journey' : 'Remove the sample journey'} quiet onPress={() => void setSample(sampleCount === 0)} />
          <Button label="Delete everything on this phone" quiet onPress={confirmWipe} style={{ borderColor: c.danger }} />
        </Section>

        <Section title="Lessons and sources">
          <Muted>Most lessons are Return’s own words. A lesson that names a teacher is a paraphrase, links to its source and appears only after a person has checked it.</Muted>
          <TextLink label="Open the lessons" onPress={() => router.push('/lessons')} />
          {waiting > 0 ? <Toggle label={t('Show {n} drafts waiting for approval', { n: waiting })} value={profile.showDrafts} onChange={(v) => void saveProfile({ ...profile, showDrafts: v })} /> : null}
        </Section>

        <Rule />
        <Muted>Return is a private practice companion. It is not therapy, medical advice or a spiritual authority. Reminders and the map are tools for your own observation.</Muted>
      </ScrollView>
    </Screen>
  );
}
