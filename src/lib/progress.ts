import { setStrength, type SetStrength } from './calc';
import { weekStart } from './dates';
import type { Exercise, Session } from './types';
import { chronological } from './workout';

export interface Point {
  key: string;
  /** Null for undated sessions. */
  date: string | null;
  label: string;
  estimated: boolean;
  /** One entry per set number. Null where there is nothing to estimate from. */
  sets: (SetStrength | null)[];
}

/** `confirmedOnly` leaves out imported sets still marked as uncertain. */
export function exercisePoints(sessions: Session[], ex: Exercise, confirmedOnly = false): Point[] {
  const out: Point[] = [];
  for (const s of chronological(sessions)) {
    if (s.status !== 'done') continue;
    const sets = s.exercises.filter((e) => e.exerciseId === ex.id).flatMap((e) => e.sets);
    if (!sets.length) continue;
    out.push({
      key: s.id,
      date: s.date,
      label: s.label ?? '',
      estimated: s.dateEstimated,
      sets: sets.map((set) => (confirmedOnly && set.uncertain ? null : setStrength(set, ex))),
    });
  }
  return out;
}

const better = (a: SetStrength | null, b: SetStrength | null) => (!a ? b : !b ? a : b.e1rm > a.e1rm ? b : a);

/** Best of each set number per week, Monday to Sunday. Undated sessions are left out. */
export function weeklyPoints(points: Point[]): Point[] {
  const weeks = new Map<string, Point>();
  for (const p of points) {
    if (!p.date) continue;
    const key = weekStart(p.date);
    const week = weeks.get(key) ?? { key, date: key, label: '', estimated: false, sets: [] };
    for (let i = 0; i < p.sets.length; i++) week.sets[i] = better(week.sets[i] ?? null, p.sets[i] ?? null);
    week.estimated ||= p.estimated;
    weeks.set(key, week);
  }
  return [...weeks.values()].sort((a, b) => (a.key < b.key ? -1 : 1));
}

export const best = (p: Point): number | null => p.sets.reduce<SetStrength | null>(better, null)?.e1rm ?? null;

export interface StrengthWeek {
  week: string;
  index: number;
}

/**
 * Overall strength. Each exercise's weekly best is divided by the average best of
 * its first two sessions (= 100). Exercises need 3 sessions to count. A skipped week
 * keeps the exercise's last value, so missing a lift does not look like a strength change.
 * Uncertain sets are left out: one misread weight would move the whole line.
 */
export function strengthIndex(sessions: Session[], exercises: Exercise[]): StrengthWeek[] {
  const series: Map<string, number>[] = [];
  for (const ex of exercises) {
    const points = exercisePoints(sessions, ex, true).filter((p) => best(p) !== null);
    if (points.length < 3) continue;
    const base = (best(points[0]!)! + best(points[1]!)!) / 2;
    if (!base) continue;
    const weeks = new Map<string, number>();
    for (const w of weeklyPoints(points)) weeks.set(w.key, (best(w)! / base) * 100);
    if (weeks.size) series.push(weeks);
  }
  const all = [...new Set(series.flatMap((s) => [...s.keys()]))].sort();
  const current = new Map<number, number>();
  return all.map((week) => {
    series.forEach((s, i) => {
      const v = s.get(week);
      if (v !== undefined) current.set(i, v);
    });
    const values = [...current.values()];
    return { week, index: values.reduce((a, b) => a + b, 0) / values.length };
  });
}
