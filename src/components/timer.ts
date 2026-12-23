import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

/**
 * A stopwatch-style countdown that stays correct when the app is backgrounded.
 * Elapsed time is computed from timestamps, never from counting ticks, so a
 * phone call or a switched app does not stretch or shorten the practice.
 */
export function useCountdown(totalSec: number, startFromSec = 0) {
  const [elapsedMs, setElapsedMs] = useState(startFromSec * 1000);
  const [running, setRunning] = useState(false);
  const accumulated = useRef(startFromSec * 1000);
  const startedAt = useRef<number | null>(null);

  const currentElapsed = useCallback(() => {
    return accumulated.current + (startedAt.current ? Date.now() - startedAt.current : 0);
  }, []);

  const tick = useCallback(() => setElapsedMs(currentElapsed()), [currentElapsed]);

  useEffect(() => {
    if (!running) return;
    tick();
    const id = setInterval(tick, 250);
    const sub = AppState.addEventListener('change', () => tick());
    return () => {
      clearInterval(id);
      sub.remove();
    };
  }, [running, tick]);

  const start = useCallback(() => {
    if (startedAt.current !== null) return;
    startedAt.current = Date.now();
    setRunning(true);
  }, []);

  const pause = useCallback(() => {
    if (startedAt.current === null) return;
    accumulated.current = currentElapsed();
    startedAt.current = null;
    setRunning(false);
    setElapsedMs(accumulated.current);
  }, [currentElapsed]);

  const finishedAt = (totalSec * 1000);
  const done = totalSec > 0 && elapsedMs >= finishedAt;
  useEffect(() => {
    if (done && running) pause();
  }, [done, running, pause]);

  const elapsedSec = Math.floor(elapsedMs / 1000);
  const remainingSec = totalSec > 0 ? Math.max(0, totalSec - elapsedSec) : 0;

  return { elapsedSec, remainingSec, running, done, start, pause };
}

export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r < 10 ? `0${r}` : r}`;
}
