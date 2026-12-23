import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import React, { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useConfirm } from '../components/Confirm';
import { Rhythm } from '../components/Rhythm';
import { Toggle } from '../components/controls';
import { Body, Button, Choice, Muted, Rule, Screen, Section, TextLink, useColors } from '../components/ui';
import { exportAll, readBackup } from '../data/backup';
import { cueLimit } from '../domain/experiments';
import { logicalDayKey } from '../domain/time';
import { LESSONS, isApproved } from '../domain/lessons';
import { LANGUAGES, getLanguage, t } from '../i18n';
import { pickTextFile, saveFile } from '../services/files';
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
  const { reminders, profile, consent, saveReminders, saveProfile, saveConsent, wipe, restore: restoreBackup, setSample, sampleCount, experiment } = useStore();
  const limit = cueLimit(experiment, logicalDayKey(new Date(), reminders.window.startMinute));
  const confirm = useConfirm();
  const waiting = LESSONS.filter((l) => !isApproved(l)).length;
  const [status, setStatus] = useState<string | null>(null);

  const exportData = async () => {
    try {
      const ok = await saveFile(`return-export-${logicalDayKey(new Date(), 0)}.json`, await exportAll(db));
      setStatus(ok ? 'Export ready. It holds everything except voice notes, in a plain file that anyone who has it can read.' : 'This device cannot share files.');
    } catch {
      setStatus('Export could not be created on this device.');
    }
  };

  const importData = async () => {
    try {
      const text = await pickTextFile();
      if (text === null) return;
      const found = readBackup(text);
      if (!found.ok) return setStatus(found.reason);
      const yes = await confirm({
        title: 'Replace what is on this phone?',
        message: t('In the file: moments {a}, practices {b}. Everything in the app now will be replaced by it.', { a: found.moments, b: found.sessions }),
        yes: 'Replace',
        no: 'Cancel',
        danger: true,
      });
      if (!yes) return;
      await restoreBackup(found.backup);
      setStatus('Restored. AI replies are off until you turn them on again.');
    } catch {
      setStatus('That file could not be restored. Nothing was changed.');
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

        <Section title="Language">
          <Choice options={LANGUAGES} value={getLanguage()} onChange={(language) => language && void saveProfile({ ...profile, language })} />
          {getLanguage() === 'ta' ? <Muted>The Tamil has not been checked by a fluent reader yet.</Muted> : null}
        </Section>

        <Section title="Appearance">
          <Choice options={THEMES} value={profile.themeMode} onChange={(m) => m && void saveProfile({ ...profile, themeMode: m })} />
          <Toggle label="Haptic feedback" value={profile.hapticsOn} onChange={(v) => void saveProfile({ ...profile, hapticsOn: v })} />
        </Section>

        <Section title="What leaves this phone">
          <Toggle label="Allow AI guide replies" value={consent.aiSharing} onChange={(v) => void saveConsent({ ...consent, aiSharing: v })} />
          <Muted>When on, you see the exact text before each question is sent, and you can take parts out. Moments are never sent.</Muted>
          <TextLink label="What the guide remembers" onPress={() => router.push('/memory')} />
          <Muted>{COMPANION_URL ? 'The AI service is set up.' : 'No AI service is set up in this version, so replies stay on this phone either way.'}</Muted>
        </Section>

        <Section title="Shortcuts">
          <TextLink label="Open an app on purpose" onPress={() => router.push('/open')} />
          <TextLink label="Time in apps" onPress={() => router.push('/usage')} />
          <Muted>A sticker with an NFC chip can bring you back at a door or a desk. With any NFC app, write this link on it, using a place of your own:</Muted>
          <Body raw selectable>return://moment?place=door</Body>
          <Muted>On Android you can also add the “One breath” widget to your home screen.</Muted>
        </Section>

        <Section title="Your data">
          <TextLink label="What stays private and what can leave" onPress={() => router.push('/privacy')} />
          <Button label="Export everything" quiet onPress={exportData} />
          <Button label="Restore from an export" quiet onPress={importData} />
          {status ? <Muted accessibilityLiveRegion="polite">{status}</Muted> : null}
          <Button label={sampleCount === 0 ? 'Load the sample journey' : 'Remove the sample journey'} quiet onPress={() => void setSample(sampleCount === 0)} />
          <Button label="Delete everything on this phone" quiet onPress={confirmWipe} style={{ borderColor: c.danger }} />
        </Section>

        <Section title="Helping with the trial">
          <TextLink label="Check this phone" onPress={() => router.push('/check')} />
          <TextLink label="Share a summary in numbers" onPress={() => router.push('/share?kind=summary')} />
          <TextLink label="Report a problem" onPress={() => router.push('/share?kind=problem')} />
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
