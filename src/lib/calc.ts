import type { Exercise, Segment, SetEntry } from './types';

export const PLATES = [45, 25, 10, 5, 2.5] as const;

/** Above this many reps a one-rep-max estimate is mostly extrapolation. */
export const RELIABLE_REPS = 12;

const round2 = (n: number) => Math.round(n * 100) / 100;

export const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

type BarInfo = Pick<Exercise, 'equipment' | 'barWeight'>;

export function segmentWeight(seg: Segment, ex: BarInfo): number | null {
  if (ex.equipment !== 'smith') return seg.weight ?? null;
  if (seg.platesPerSide) return round2(ex.barWeight + 2 * sum(seg.platesPerSide));
  if (seg.plateWeightTotal !== undefined) return round2(ex.barWeight + seg.plateWeightTotal);
  return null;
}

/** Fewest plates that make the per-side weight. Returns null if these plates cannot. */
export function platesFor(perSide: number): number[] | null {
  const out: number[] = [];
  let left = perSide;
  for (const p of PLATES) {
    while (left >= p - 1e-9) {
      out.push(p);
      left = round2(left - p);
    }
  }
  return left === 0 ? out : null;
}

export function e1rm(weight: number, reps: number): number {
  return weight * (1 + reps / 30);
}

export interface SetStrength {
  weight: number;
  reps: number;
  e1rm: number;
  reliable: boolean;
}

/**
 * Strength shown by a set. Drop segments and extra reps do not count.
 * For a left/right set, the weaker side counts.
 */
export function setStrength(set: Pick<SetEntry, 'segments'>, ex: BarInfo): SetStrength | null {
  const first = set.segments[0];
  if (!first) return null;
  const counted = first.side === 'both' ? [first] : set.segments.filter((s) => s.side !== 'both').slice(0, 2);
  const results: SetStrength[] = [];
  for (const seg of counted) {
    const weight = segmentWeight(seg, ex);
    if (weight === null || seg.reps === null) return null;
    results.push({ weight, reps: seg.reps, e1rm: e1rm(weight, seg.reps), reliable: seg.reps <= RELIABLE_REPS });
  }
  return results.reduce((low, r) => (r.e1rm < low.e1rm ? r : low));
}

export type Change =
  | { kind: 'reps'; delta: number }
  | { kind: 'e1rm'; delta: number };

export function compareSets(prev: SetStrength | null, cur: SetStrength | null): Change | null {
  if (!prev || !cur) return null;
  if (prev.weight === cur.weight) return { kind: 'reps', delta: round2(cur.reps - prev.reps) };
  return { kind: 'e1rm', delta: cur.e1rm - prev.e1rm };
}
