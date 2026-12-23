/** The browser preview makes its own bell and rain, so the single file needs no sound files. */
let ctx: AudioContext | null = null;
let rain: { stop: () => void } | null = null;

function audio(): AudioContext | null {
  try {
    ctx ??= new AudioContext();
    void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

export async function ringBell(): Promise<void> {
  const a = audio();
  if (!a) return;
  for (const [f, level, seconds] of [[264, 0.25, 4], [528, 0.16, 3], [712, 0.09, 2], [1056, 0.05, 1.5]] as const) {
    const osc = a.createOscillator();
    const gain = a.createGain();
    osc.frequency.value = f;
    gain.gain.setValueAtTime(level, a.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + seconds);
    osc.connect(gain).connect(a.destination);
    osc.start();
    osc.stop(a.currentTime + seconds);
  }
}

export async function startRain(): Promise<void> {
  const a = audio();
  if (!a || rain) return;
  const buffer = a.createBuffer(1, a.sampleRate * 4, a.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const source = a.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  const filter = a.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 1400;
  const gain = a.createGain();
  gain.gain.value = 0.12;
  source.connect(filter).connect(gain).connect(a.destination);
  source.start();
  rain = { stop: () => source.stop() };
}

export function stopRain(): void {
  rain?.stop();
  rain = null;
}
