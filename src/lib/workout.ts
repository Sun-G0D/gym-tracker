import { platesFor } from './calc';
import { localDate } from './dates';
import type { Draft, Exercise, Segment, Session, SessionExercise, SetEntry, Template, WorkoutType } from './types';

export const uid = () => crypto.randomUUID();

/** Oldest first. Undated sessions come before dated ones, in their own order. */
export function chronological(sessions: Session[]): Session[] {
  return [...sessions].sort((a, b) => {
    if (a.date !== b.date) {
      if (a.date === null) return -1;
      if (b.date === null) return 1;
      return a.date < b.date ? -1 : 1;
    }
    if (a.startedAt && b.startedAt) return a.startedAt < b.startedAt ? -1 : 1;
    if (a.startedAt || b.startedAt) return a.startedAt ? 1 : -1;
    return a.order - b.order;
  });
}

/** The latest finished session before `current` that has sets for this exercise. */
export function lastTime(sessions: Session[], exerciseId: string, current?: Session): SessionExercise | null {
  const sorted = chronological(sessions);
  const at = current ? sorted.findIndex((s) => s.id === current.id) : -1;
  const before = at >= 0 ? sorted.slice(0, at) : sorted;
  for (const s of before.reverse()) {
    if (s.status !== 'done') continue;
    const found = s.exercises.find((e) => e.exerciseId === exerciseId && e.sets.length > 0);
    if (found) return found;
  }
  return null;
}

export function lastSetup(sessions: Session[], exerciseId: string): string | null {
  for (const s of chronological(sessions).reverse()) {
    const found = s.exercises.find((e) => e.exerciseId === exerciseId && e.setup);
    if (found) return found.setup;
  }
  return null;
}

export function newSessionExercise(exerciseId: string, plannedSets: number, sessions: Session[]): SessionExercise {
  return {
    id: uid(),
    exerciseId,
    setup: lastSetup(sessions, exerciseId),
    note: null,
    plannedSets,
    sets: [],
    draft: null,
  };
}

export function startSession(
  type: WorkoutType,
  list: Template['exercises'],
  sessions: Session[],
  now: Date,
): Session {
  return {
    id: uid(),
    label: null,
    order: Math.max(0, ...sessions.map((s) => s.order)) + 1,
    date: localDate(now),
    dateEstimated: false,
    type,
    note: null,
    startedAt: now.toISOString(),
    finishedAt: null,
    status: 'active',
    exercises: list.map((e) => newSessionExercise(e.exerciseId, e.sets, sessions)),
    position: 0,
    rest: null,
  };
}

const DEFAULT_WEIGHT = { smith: 0, dumbbell: 20, cable: 20, machine: 40 } as const;

export function blankSegment(ex: Exercise): Segment {
  const base = { reps: 8, toFailure: true, extraReps: 0, side: 'both' as const };
  return ex.equipment === 'smith' ? { platesPerSide: [], ...base } : { weight: DEFAULT_WEIGHT[ex.equipment], ...base };
}

/** What to show for the next set: the same set last time, else the closest earlier one. */
export function prefill(ex: Exercise, entry: SessionExercise, last: SessionExercise | null): Draft {
  const index = entry.sets.length;
  const source = last?.sets[index] ?? entry.sets[index - 1] ?? last?.sets.at(-1);
  const seg = source?.segments[0];
  if (!seg) return { segments: [blankSegment(ex)], note: null };

  const reps =
    seg.reps ?? entry.sets.at(-1)?.segments[0]?.reps ?? last?.sets.findLast((s) => s.segments[0]?.reps != null)?.segments[0]?.reps ?? 8;
  const base = { reps, toFailure: true, extraReps: 0, side: 'both' as const };
  if (ex.equipment === 'smith') {
    const plates = seg.platesPerSide ?? platesFor((seg.plateWeightTotal ?? 0) / 2) ?? [];
    return { segments: [{ platesPerSide: [...plates], ...base }], note: null };
  }
  return { segments: [{ weight: seg.weight ?? 0, ...base }], note: null };
}

export function replaceExercise(s: Session, id: string, change: (e: SessionExercise) => SessionExercise): Session {
  return { ...s, exercises: s.exercises.map((e) => (e.id === id ? change(e) : e)) };
}

/** Saves a set, records the rest before it, and restarts the stopwatch. */
export function logSet(s: Session, entryId: string, draft: Draft, now: number): Session {
  const set: SetEntry = {
    id: uid(),
    segments: draft.segments,
    loggedAt: new Date(now).toISOString(),
    restSeconds: s.rest ? Math.max(0, Math.round(((s.rest.endedAt ?? now) - s.rest.since) / 1000)) : null,
    restKind: s.rest ? (s.rest.endedAt === null ? 'set-to-set' : 'rest') : null,
    note: draft.note,
    raw: null,
    uncertain: null,
  };
  const next = replaceExercise(s, entryId, (e) => ({ ...e, sets: [...e.sets, set], draft: null }));
  const at = next.exercises.findIndex((e) => e.id === entryId);
  const entry = next.exercises[at];
  let position = at;
  if (entry && entry.sets.length === entry.plannedSets) {
    const ahead = next.exercises.findIndex((e, i) => i > at && e.sets.length < e.plannedSets);
    const any = next.exercises.findIndex((e) => e.sets.length < e.plannedSets);
    position = ahead >= 0 ? ahead : any >= 0 ? any : at;
  }
  return { ...next, position, rest: { since: now, endedAt: null } };
}

/** The set that started the current stopwatch, if it can still be taken back. */
export function lastLogged(s: Session): { entry: SessionExercise; set: SetEntry } | null {
  const since = s.rest && new Date(s.rest.since).toISOString();
  for (const entry of s.exercises) {
    const set = entry.sets.at(-1);
    if (since && set?.loggedAt === since) return { entry, set };
  }
  return null;
}

/** Takes back the last logged set: its numbers return to the form and the earlier stopwatch resumes. */
export function undoLog(s: Session): Session {
  const found = lastLogged(s);
  if (!found || !s.rest) return s;
  const { entry, set } = found;
  const { restSeconds, restKind } = set;
  // The rest before this set began when the previous one was logged.
  const before = s.exercises
    .flatMap((e) => e.sets)
    .filter((x) => x.id !== set.id && x.loggedAt)
    .map((x) => Date.parse(x.loggedAt!));
  const since = before.length ? Math.max(...before) : null;
  return {
    ...replaceExercise(s, entry.id, (e) => ({ ...e, sets: e.sets.slice(0, -1), draft: { segments: set.segments, note: set.note } })),
    position: s.exercises.indexOf(entry),
    rest: since === null || restSeconds === null ? null : { since, endedAt: restKind === 'rest' ? since + restSeconds * 1000 : null },
  };
}

export function startNextSet(s: Session, now: number): Session {
  return s.rest && s.rest.endedAt === null ? { ...s, rest: { ...s.rest, endedAt: now } } : s;
}

export function finishSession(s: Session, now: Date): Session {
  return {
    ...s,
    status: 'done',
    finishedAt: now.toISOString(),
    rest: null,
    exercises: s.exercises.filter((e) => e.sets.length > 0).map((e) => ({ ...e, draft: null })),
    position: 0,
  };
}

export const totalSets = (s: Session) => s.exercises.reduce((n, e) => n + e.sets.length, 0);
