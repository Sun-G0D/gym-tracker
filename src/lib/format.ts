import { segmentWeight, type Change } from './calc';
import type { Exercise, Segment, Session, SetEntry } from './types';

export const num = (n: number) => String(Math.round(n * 100) / 100);

const reps = (seg: Segment) => {
  const base = seg.reps === null ? '?' : num(seg.reps);
  return seg.extraReps ? `${base} +${num(seg.extraReps)}` : base;
};

export function segmentText(seg: Segment, ex: Pick<Exercise, 'equipment' | 'barWeight'>): string {
  const w = segmentWeight(seg, ex);
  const side = seg.side === 'both' ? '' : seg.side === 'left' ? 'L ' : 'R ';
  return `${side}${w === null ? '?' : num(w)} × ${reps(seg)}`;
}

export function setText(set: Pick<SetEntry, 'segments'>, ex: Pick<Exercise, 'equipment' | 'barWeight'>): string {
  return set.segments.map((s) => segmentText(s, ex)).join(', ');
}

export function changeText(c: Change): string {
  if (c.kind === 'reps') {
    if (c.delta === 0) return 'Same';
    return `${c.delta > 0 ? '+' : '−'}${num(Math.abs(c.delta))} ${Math.abs(c.delta) === 1 ? 'rep' : 'reps'}`;
  }
  const d = Math.round(c.delta * 10) / 10;
  if (d === 0) return 'Same';
  return `${d > 0 ? '+' : '−'}${num(Math.abs(d))} lb est. max`;
}

export const typeName = { upper: 'Upper', lower: 'Lower', custom: 'Custom' } as const;

export function sessionTitle(s: Session): string {
  return s.label ? `${typeName[s.type]} ${s.label}` : typeName[s.type];
}
