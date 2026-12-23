import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

/** The current time, refreshed every 30 seconds and when the app comes back, so an app left open overnight moves on. */
export function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const tick = () => setNow(new Date());
    const every = setInterval(tick, 30_000);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && tick());
    return () => {
      clearInterval(every);
      sub.remove();
    };
  }, []);
  return now;
}
