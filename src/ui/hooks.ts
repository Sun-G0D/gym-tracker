import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useState } from 'react';
import { db } from '../lib/db';
import type { Exercise } from '../lib/types';

/** Current time, refreshed while visible. Timers pause when iOS locks; the clock does not. */
export function useNow(everyMs = 500): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const id = setInterval(tick, everyMs);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [everyMs]);
  return now;
}

/** Keeps the screen on. iOS drops the lock when the app is hidden, so ask again on return. */
export function useWakeLock() {
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    let gone = false;
    const ask = async () => {
      if (document.visibilityState !== 'visible' || (lock && !lock.released)) return;
      try {
        const next = await navigator.wakeLock?.request('screen');
        if (gone) void next?.release();
        else lock = next ?? null;
      } catch {
        // Refused, for example in Low Power Mode. Logging works the same without it.
      }
    };
    void ask();
    document.addEventListener('visibilitychange', ask);
    // iOS can refuse right after a return, then allow it from a tap.
    document.addEventListener('pointerup', ask);
    return () => {
      gone = true;
      document.removeEventListener('visibilitychange', ask);
      document.removeEventListener('pointerup', ask);
      void lock?.release().catch(() => undefined);
    };
  }, []);
}

export function useExercises() {
  const list = useLiveQuery(() => db.exercises.toArray());
  const byId = useMemo(() => new Map((list ?? []).map((e): [string, Exercise] => [e.id, e])), [list]);
  return { list, byId };
}

export const useSessions = () => useLiveQuery(() => db.sessions.toArray());

export const isInstalled = () =>
  matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;

export const isIos = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
