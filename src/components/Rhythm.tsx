import React, { useEffect, useMemo, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { planSchedule } from '../domain/cues';
import { MINUTES_PER_DAY, formatMinute, minuteOfDay } from '../domain/time';
import type { ReminderSettings } from '../domain/types';
import { t } from '../i18n';
import { getPermission, requestPermission, sendTestCue, type PermissionState } from '../services/notifications';
import { space } from '../theme';
import { Stepper, Toggle } from './controls';
import { Button, Chip, Choice, Label, Muted, TextLink } from './ui';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const FREQUENCY = [{ id: 'few', label: 'Few' }, { id: 'normal', label: 'Some' }, { id: 'often', label: 'Many' }] as const;
const TIMING = [{ id: 'varied', label: 'Different times each day' }, { id: 'fixed', label: 'Times I choose' }] as const;
const wrap = (m: number) => (m + MINUTES_PER_DAY) % MINUTES_PER_DAY;

/** The personal day, quiet hours and cues. Used in Settings and in the introduction. */
export function Rhythm({ value, onChange, full = true, dailyLimit }: { value: ReminderSettings; onChange: (r: ReminderSettings) => void; full?: boolean; dailyLimit?: number }) {
  const [permission, setPermission] = useState<PermissionState>('undetermined');
  const [tested, setTested] = useState(false);
  useEffect(() => { void getPermission().then(setPermission); }, []);

  const start = value.window.startMinute;
  const end = wrap(start + value.window.lengthMinute);
  const setDay = (s: number, e: number) => {
    const length = Math.max(240, wrap(e - s)); // at least four hours
    onChange({ ...value, window: { startMinute: s, lengthMinute: length } });
  };
  const quiet = value.quiet;
  // The very same plan that is given to the phone, so what is shown is what will arrive.
  const next = useMemo(() => planSchedule(value, new Date(), { days: 7, dailyLimit }).filter((x) => x.kind === 'cue').slice(0, 4), [value, dailyLimit]);

  return (
    <View style={{ gap: space.md }}>
      <Toggle label="Gentle reminders" value={value.enabled} onChange={(v) => onChange({ ...value, enabled: v })} />
      {full ? <Toggle label="Pause all reminders" value={value.pauseAll} onChange={(v) => onChange({ ...value, pauseAll: v })} /> : null}
      <Stepper label="Day starts" value={formatMinute(start)} onMinus={() => setDay(wrap(start - 30), end)} onPlus={() => setDay(wrap(start + 30), end)} />
      <Stepper label="Day ends" value={formatMinute(end)} onMinus={() => setDay(start, wrap(end - 30))} onPlus={() => setDay(start, wrap(end + 30))} />
      <Toggle label="Quiet hours" value={quiet !== null} onChange={(v) => onChange({ ...value, quiet: v ? { startMinute: 22 * 60, endMinute: 7 * 60 } : null })} />
      {quiet ? (
        <>
          <Stepper label="Quiet from" value={formatMinute(quiet.startMinute)} onMinus={() => onChange({ ...value, quiet: { ...quiet, startMinute: wrap(quiet.startMinute - 30) } })} onPlus={() => onChange({ ...value, quiet: { ...quiet, startMinute: wrap(quiet.startMinute + 30) } })} />
          <Stepper label="Quiet until" value={formatMinute(quiet.endMinute)} onMinus={() => onChange({ ...value, quiet: { ...quiet, endMinute: wrap(quiet.endMinute - 30) } })} onPlus={() => onChange({ ...value, quiet: { ...quiet, endMinute: wrap(quiet.endMinute + 30) } })} />
        </>
      ) : null}

      {value.enabled ? (
        <View style={{ gap: space.md }}>
          <View style={{ gap: space.sm }}>
            <Label>Days</Label>
            <View style={styles.chips}>
              {WEEKDAYS.map((name, d) => (
                <Chip key={name} label={name} selected={value.weekdays.includes(d)} onPress={() => onChange({ ...value, weekdays: value.weekdays.includes(d) ? value.weekdays.filter((x) => x !== d) : [...value.weekdays, d].sort() })} />
              ))}
            </View>
          </View>
          <View style={{ gap: space.sm }}>
            <Label>When cues arrive</Label>
            <Choice options={TIMING} value={value.timing} onChange={(v) => v && onChange({ ...value, timing: v })} />
            {value.timing === 'varied' ? (
              <Choice options={FREQUENCY} value={value.frequency} onChange={(v) => v && onChange({ ...value, frequency: v })} />
            ) : (
              <>
                {value.fixedTimes.map((m, i) => {
                  const set = (n: number) => onChange({ ...value, fixedTimes: value.fixedTimes.map((x, k) => (k === i ? wrap(n) : x)) });
                  return (
                    <View key={i}>
                      <Stepper label={t('Cue {n}', { n: i + 1 })} value={formatMinute(m)} onMinus={() => set(m - 15)} onPlus={() => set(m + 15)} />
                      <TextLink label="Remove this time" onPress={() => onChange({ ...value, fixedTimes: value.fixedTimes.filter((_, k) => k !== i) })} />
                    </View>
                  );
                })}
                {value.fixedTimes.length < 6 ? <TextLink label="Add a time" onPress={() => onChange({ ...value, fixedTimes: [...value.fixedTimes, 12 * 60] })} /> : null}
              </>
            )}
            <Muted raw>
              {next.length ? t('Next cues: {list}.', { list: next.map((x) => `${t(WEEKDAYS[x.at.getDay()]!)} ${formatMinute(minuteOfDay(x.at))}`).join(', ') }) : t('No cue fits these settings.')} {t('Never more than six in a day.')}
            </Muted>
          </View>
          <Toggle label="One question in the evening" value={value.evening} onChange={(v) => onChange({ ...value, evening: v })} />
          <Toggle label="Hide details on the lock screen" value={value.discreetPreviews} onChange={(v) => onChange({ ...value, discreetPreviews: v })} />
          <Toggle label="Soft bell with cues" value={value.chime} onChange={(v) => onChange({ ...value, chime: v })} />
          <Toggle label="Vibrate with cues" value={value.vibrate} onChange={(v) => onChange({ ...value, vibrate: v })} />
          {Platform.OS === 'web' ? (
            <Muted>This is a browser preview. Reminders only work in the phone app.</Muted>
          ) : permission === 'granted' ? (
            full ? <Button label={tested ? 'On its way. Lock your phone now.' : 'Send a test cue'} quiet onPress={async () => { setTested(await sendTestCue(value)); setTimeout(() => setTested(false), 8000); }} /> : null
          ) : (
            <Button label={permission === 'denied' ? 'Notifications are off in your phone’s settings' : 'Allow gentle reminders'} quiet disabled={permission === 'denied'} onPress={async () => setPermission(await requestPermission())} />
          )}
        </View>
      ) : null}
      <Muted>Everything works without reminders.</Muted>
    </View>
  );
}

const styles = StyleSheet.create({ chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm } });
