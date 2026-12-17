import { LIBRARY, makeExercise } from '../src/lib/library';
import type { Segment, Session, SetEntry } from '../src/lib/types';

export const bench = { ...LIBRARY[0]! };
export const pulldown = LIBRARY.find((e) => e.id === 'lat-pulldown')!;
export const curl = LIBRARY.find((e) => e.id === 'db-curl')!;
export { makeExercise };

export const seg = (s: Partial<Segment>): Segment => ({ reps: 8, toFailure: true, extraReps: 0, side: 'both', ...s });

let n = 0;
export const set = (...segments: Segment[]): SetEntry => ({
  id: `set-${++n}`,
  segments,
  loggedAt: null,
  restSeconds: null,
  restKind: null,
  note: null,
  raw: null,
  uncertain: null,
});

export const session = (order: number, date: string | null, exercises: Record<string, SetEntry[]>): Session => ({
  id: `s-${order}`,
  label: `D${order}`,
  order,
  date,
  dateEstimated: false,
  type: 'upper',
  note: null,
  startedAt: null,
  finishedAt: null,
  status: 'done',
  position: 0,
  rest: null,
  exercises: Object.entries(exercises).map(([exerciseId, sets]) => ({
    id: `${order}-${exerciseId}`,
    exerciseId,
    setup: null,
    note: null,
    plannedSets: 3,
    sets,
    draft: null,
  })),
});
