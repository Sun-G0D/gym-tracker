import { describe, expect, it } from 'vitest';
import { compareSets, platesFor, segmentWeight, setStrength } from '../src/lib/calc';
import { changeText, setText } from '../src/lib/format';
import { bench, curl, pulldown, seg, set } from './helpers';

describe('Smith weight', () => {
  it('adds the bar to both sides', () => {
    expect(segmentWeight(seg({ platesPerSide: [25, 10] }), bench)).toBe(80);
    expect(segmentWeight(seg({ platesPerSide: [] }), bench)).toBe(10);
    expect(segmentWeight(seg({ plateWeightTotal: 70 }), bench)).toBe(80);
  });
  it('follows the bar setting without touching the plates', () => {
    const s = seg({ platesPerSide: [25, 10] });
    expect(segmentWeight(s, { ...bench, barWeight: 20 })).toBe(90);
    expect(setStrength(set({ ...s, reps: 9 }), { ...bench, barWeight: 20 })!.e1rm).toBeCloseTo(117, 5);
    expect(s.platesPerSide).toEqual([25, 10]);
  });
  it('finds plates for a per-side weight', () => {
    expect(platesFor(42.5)).toEqual([25, 10, 5, 2.5]);
    expect(platesFor(0)).toEqual([]);
    expect(platesFor(1)).toBeNull();
  });
});

describe('set strength', () => {
  it('estimates a one-rep max', () => {
    expect(setStrength(set(seg({ platesPerSide: [25, 10], reps: 9 })), bench)!.e1rm).toBeCloseTo(104, 5);
    expect(setStrength(set(seg({ platesPerSide: [25], reps: 8 })), bench)!.e1rm).toBeCloseTo(76, 5);
  });
  it('ignores drops and extra reps', () => {
    const plain = setStrength(set(seg({ weight: 90, reps: 5 })), pulldown);
    expect(setStrength(set(seg({ weight: 90, reps: 5, extraReps: 4 }), seg({ weight: 85, reps: 1 })), pulldown)).toEqual(plain);
  });
  it('uses the weaker side', () => {
    const s = set(seg({ weight: 15, reps: 4, side: 'right' }), seg({ weight: 15, reps: 5, side: 'left' }));
    expect(setStrength(s, curl)!.reps).toBe(4);
  });
  it('skips sets without reps or weight, and flags high reps', () => {
    expect(setStrength(set(seg({ weight: 90, reps: null })), pulldown)).toBeNull();
    expect(setStrength(set(seg({ reps: 8 })), pulldown)).toBeNull();
    expect(setStrength(set(seg({ weight: 5, reps: 13 })), pulldown)!.reliable).toBe(false);
    expect(setStrength(set(seg({ weight: 5, reps: 12 })), pulldown)!.reliable).toBe(true);
  });
});

describe('comparing sets', () => {
  const of = (weight: number, reps: number) => setStrength(set(seg({ weight, reps })), pulldown);
  it('shows reps at the same weight and estimated max otherwise', () => {
    expect(changeText(compareSets(of(100, 8), of(100, 9))!)).toBe('+1 rep');
    expect(changeText(compareSets(of(100, 8), of(100, 7.25))!)).toBe('−0.75 reps');
    expect(changeText(compareSets(of(100, 8), of(100, 8))!)).toBe('Same');
    expect(compareSets(of(80, 5), of(75, 8))).toEqual({ kind: 'e1rm', delta: expect.closeTo(1.6667, 3) });
    expect(changeText(compareSets(of(80, 5), of(75, 8))!)).toBe('+1.7 lb est. max');
    expect(compareSets(null, of(80, 5))).toBeNull();
  });
  it('writes sets the way they are read aloud', () => {
    expect(setText(set(seg({ weight: 90, reps: 5 }), seg({ weight: 85, reps: 1, extraReps: 2 })), pulldown)).toBe('90 × 5, 85 × 1 +2');
  });
});
