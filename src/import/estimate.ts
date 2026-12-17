import { addDays } from '../lib/dates';
import type { WorkoutType } from '../lib/types';

interface Datable {
  type: WorkoutType;
  order: number;
  date: string | null;
  dateEstimated: boolean;
}

/** Counts back from the last session of each type. Known dates are never touched. */
export function estimateDates<T extends Datable>(sessions: T[], lastDate: string, spacingDays: number): T[] {
  const result = new Map<T, T>();
  for (const type of ['upper', 'lower', 'custom'] as const) {
    const undated = sessions.filter((s) => s.type === type && s.date === null).sort((a, b) => b.order - a.order);
    undated.forEach((s, i) =>
      result.set(s, { ...s, date: addDays(lastDate, -Math.round(i * spacingDays)), dateEstimated: true }),
    );
  }
  return sessions.map((s) => result.get(s) ?? s);
}
