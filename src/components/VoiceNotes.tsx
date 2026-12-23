import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus, useAudioRecorder, useAudioRecorderState } from 'expo-audio';
import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { VoiceNote } from '../domain/types';
import { t } from '../i18n';
import { keepRecording, shareVoice, voiceSupported, voiceUri } from '../services/voice';
import { useStore } from '../state/store';
import { space } from '../theme';
import { useConfirm } from './Confirm';
import { formatClock } from './timer';
import { Body, Button, Muted, TextLink, useColors } from './ui';

const LONGEST = 180;

/** Speak instead of typing. The recording belongs to a moment and stays on the phone. */
export function VoiceRecorder({ entryId }: { entryId: string }) {
  if (!voiceSupported) return <Muted>On a phone you can also speak here instead of typing.</Muted>;
  return <Recorder entryId={entryId} />;
}

function Recorder({ entryId }: { entryId: string }) {
  const { saveVoice } = useStore();
  const recorder = useAudioRecorder(RecordingPresets.LOW_QUALITY);
  const state = useAudioRecorderState(recorder, 500);
  const [status, setStatus] = useState<string | null>(null);
  const seconds = Math.floor(state.durationMillis / 1000);
  const ending = useRef(false);

  const begin = async () => {
    setStatus(null);
    try {
      if (!(await requestRecordingPermissionsAsync()).granted) return setStatus('The microphone is not allowed. You can change that in the phone’s settings, or type instead.');
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      ending.current = false;
    } catch {
      setStatus('Recording did not start. Please type instead.');
    }
  };
  const end = async () => {
    if (ending.current) return;
    ending.current = true;
    const length = Math.max(1, Math.round(recorder.currentTime));
    try {
      await recorder.stop();
      await setAudioModeAsync({ allowsRecording: false });
      if (!recorder.uri) throw new Error('no file');
      const id = `v-${Date.now()}`;
      await saveVoice({ id, entryId, file: await keepRecording(recorder.uri, id), seconds: length, createdAt: Date.now() });
    } catch {
      setStatus('That recording could not be kept.');
    }
  };
  useEffect(() => {
    if (state.isRecording && seconds >= LONGEST) void end();
  }); // checks once each half second while recording

  return (
    <View style={{ gap: space.xs }}>
      <Button label={state.isRecording ? t('Stop recording ({time})', { time: formatClock(seconds) }) : 'Speak instead'} quiet onPress={() => void (state.isRecording ? end() : begin())} />
      <Muted>{status ?? 'Up to three minutes. It stays on this phone and is not turned into text.'}</Muted>
    </View>
  );
}

export function VoiceList({ entryId }: { entryId: string }) {
  const { voices } = useStore();
  return <>{voices.filter((v) => v.entryId === entryId).map((v) => <Player key={v.id} note={v} />)}</>;
}

function Player({ note }: { note: VoiceNote }) {
  const c = useColors();
  const { removeVoice } = useStore();
  const confirm = useConfirm();
  const player = useAudioPlayer(voiceUri(note.file));
  const { playing, currentTime, didJustFinish } = useAudioPlayerStatus(player);
  useEffect(() => {
    if (didJustFinish) void player.seekTo(0).then(() => player.pause());
  }, [didJustFinish, player]);
  return (
    <View style={[styles.row, { borderColor: c.line }]}>
      <Body raw style={{ flex: 1 }}>{t('Voice note')} · {formatClock(playing ? Math.floor(currentTime) : note.seconds)}</Body>
      <TextLink label={playing ? 'Pause it' : 'Play'} onPress={() => (playing ? player.pause() : player.play())} />
      <TextLink label="Share" onPress={() => void shareVoice(note.file)} />
      <TextLink label="Delete" danger onPress={async () => {
        if (await confirm({ title: 'Delete this voice note?', message: 'It cannot be brought back.', yes: 'Delete', no: 'Keep', danger: true })) await removeVoice(note);
      }} />
    </View>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', alignItems: 'center', gap: space.md, borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: space.xs } });
