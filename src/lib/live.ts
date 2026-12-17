import type { GymDb } from './db';
import type { Session } from './types';

/**
 * IndexedDB commits a few milliseconds after a tap, and closing the app in that gap
 * would lose the set. localStorage writes before the tap finishes, so the open workout
 * is mirrored there and put back on launch.
 */
const KEY = 'gym-live-workout';

export function mirror(s: Session) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // Full or blocked. The database write still happens.
  }
}

export function clearMirror() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Nothing to clear.
  }
}

/** The mirror is written first, so for a workout still open it is never older. */
export async function recover(db: GymDb): Promise<void> {
  try {
    const text = localStorage.getItem(KEY);
    if (!text) return;
    const s = JSON.parse(text) as Session;
    const stored = await db.sessions.get(s.id);
    if (stored?.status === 'active') await db.sessions.put(s);
    clearMirror();
  } catch {
    clearMirror();
  }
}
