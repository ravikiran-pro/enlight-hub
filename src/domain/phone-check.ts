/** What only a person with the phone in their hand can test. In the order that is quickest. */
export type CheckAction = 'bell' | 'rain' | 'vibrate' | 'cue' | 'end' | 'voice' | 'practice' | 'settings' | null;

export interface PhoneCheck {
  id: string;
  title: string;
  how: string;
  action: CheckAction;
  button?: string;
}

export const CHECKS: PhoneCheck[] = [
  { id: 'bell', title: 'Bell', how: 'Turn the media volume up first. You should hear one bell.', action: 'bell', button: 'Ring the bell' },
  { id: 'rain', title: 'Rain', how: 'It plays for ten seconds. Lock the phone while it plays: it should go on.', action: 'rain', button: 'Play the rain' },
  { id: 'vibrate', title: 'Vibration', how: 'You should feel two short pulses.', action: 'vibrate', button: 'Vibrate' },
  { id: 'cue', title: 'Reminder on a locked phone', how: 'Press the button and lock the phone. It comes in about ten seconds, with a sound if the phone is not on silent.', action: 'cue', button: 'Send a test cue' },
  { id: 'buttons', title: 'Buttons on the reminder', how: 'On that reminder, press “Noticed”. It should disappear without opening the app.', action: null },
  { id: 'end', title: 'End of a practice on a locked phone', how: 'Press the button and lock the phone. After fifteen seconds it should vibrate and ring.', action: 'end', button: 'Start fifteen seconds' },
  { id: 'practice', title: 'One whole practice', how: 'Do one minute. A bell at the start, a bell at the end, and your note afterwards in Replay.', action: 'practice', button: 'Open a practice' },
  { id: 'voice', title: 'Voice note', how: 'Record a few words, save, and play it in Replay.', action: 'voice', button: 'Record something' },
  { id: 'keeps', title: 'Nothing is lost', how: 'Close the app completely and open it again. What you wrote should still be there.', action: null },
  { id: 'look', title: 'Easy to read', how: 'Look at every tab in Tamil and English, light and dark. Is anything cut off or hard to press?', action: 'settings', button: 'Open settings' },
];

export type CheckResult = { ok: boolean; note: string };
export type CheckResults = Record<string, CheckResult>;

/** A report that can be pasted straight into a chat with whoever fixes the app. English on purpose. */
export function checkReport(results: CheckResults, about: string[], errors: string[]): string {
  const line = (c: PhoneCheck) => {
    const r = results[c.id];
    return `${r ? (r.ok ? 'OK  ' : 'FAIL') : '-   '} ${c.title}${r?.note.trim() ? `: ${r.note.trim()}` : ''}`;
  };
  return ['Return phone check', ...about, '', ...CHECKS.map(line), ...(errors.length ? ['', 'Errors:', ...errors] : [])].join('\n');
}
