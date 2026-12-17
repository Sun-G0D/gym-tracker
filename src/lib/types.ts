export type Equipment = 'smith' | 'dumbbell' | 'cable' | 'machine';
export type WorkoutType = 'upper' | 'lower' | 'custom';
export type Side = 'both' | 'left' | 'right';
export type RestKind = 'rest' | 'set-to-set';

/** One continuous run of reps at one weight. A normal set has exactly one. */
export interface Segment {
  /** Smith only: plates on ONE side of the bar. */
  platesPerSide?: number[];
  /** Smith only, when notes give just a total: both sides, without the bar. */
  plateWeightTotal?: number;
  /** Everything except Smith. For dumbbells, the weight of one dumbbell. */
  weight?: number;
  reps: number | null;
  toFailure: boolean | null;
  /** Partial or assisted reps after the main reps. Never counted toward strength. */
  extraReps: number;
  side: Side;
}

export interface SetEntry {
  id: string;
  segments: Segment[];
  /** ISO timestamp; null for imported sets. */
  loggedAt: string | null;
  restSeconds: number | null;
  restKind: RestKind | null;
  note: string | null;
  raw: string | null;
  uncertain: string | null;
}

export interface Draft {
  segments: Segment[];
  note: string | null;
}

export interface SessionExercise {
  id: string;
  exerciseId: string;
  setup: string | null;
  note: string | null;
  plannedSets: number;
  sets: SetEntry[];
  /** The next set as currently entered, so a killed app loses nothing. */
  draft: Draft | null;
}

export interface Session {
  id: string;
  label: string | null;
  order: number;
  /** Local calendar date at the start of the workout. */
  date: string | null;
  dateEstimated: boolean;
  type: WorkoutType;
  note: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  status: 'active' | 'done';
  exercises: SessionExercise[];
  /** Which exercise was on screen. */
  position: number;
  rest: RestClock | null;
}

/** Elapsed time is always derived from these, never counted. */
export interface RestClock {
  since: number;
  endedAt: number | null;
}

export interface Exercise {
  id: string;
  name: string;
  equipment: Equipment;
  /** Smith starting resistance in lb. Applied to all history, so it is not stored per set. */
  barWeight: number;
  /** Dumbbell picker step in lb. */
  step: number;
  group: 'upper' | 'lower' | 'any';
  /** Offered first when swapping. */
  swapId?: string;
}

export interface Template {
  id: string;
  name: string;
  type: WorkoutType;
  exercises: { exerciseId: string; sets: number }[];
}

export interface Settings {
  id: 'settings';
  lastBackupAt: string | null;
  installHintDismissed: boolean;
}
