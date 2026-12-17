import { afterEach, describe, expect, it, vi } from 'vitest';
import { clock, localDate, weekStart, isDate } from '../src/lib/dates';
import { UPPER } from '../src/lib/library';
import { exercisePoints, strengthIndex, weeklyPoints } from '../src/lib/progress';
import { finishSession, lastTime, logSet, prefill, startNextSet, startSession, undoLog } from '../src/lib/workout';
import { bench, pulldown, seg, session, set } from './helpers';

const draft = { segments: [seg({ weight: 100 })], note: null };

describe('dates', () => {
  afterEach(() => vi.unstubAllEnvs());
  it('keeps a workout on the phone date it started, across midnight', () => {
    vi.stubEnv('TZ', 'America/Los_Angeles');
    const start = new Date(2026, 11, 16, 23, 50);
    expect(start.toISOString().slice(0, 10)).toBe('2026-12-17'); // UTC has already moved on
    const s = startSession('upper', UPPER.exercises, [], start);
    const done = finishSession(logSet(s, s.exercises[0]!.id, draft, start.getTime()), new Date(2026, 11, 17, 0, 40));
    expect(done.date).toBe('2026-12-16');
  });
  it('starts weeks on Monday and handles year and clock changes', () => {
    expect(weekStart('2026-12-16')).toBe('2026-12-14');
    expect(weekStart('2026-12-20')).toBe('2026-12-14');
    expect(weekStart('2027-01-01')).toBe('2026-12-28');
    expect(localDate(new Date(2026, 0, 5))).toBe('2026-01-05');
  });
  it('rejects impossible dates', () => {
    expect(isDate('2026-02-30')).toBe(false);
    expect(isDate('2026-02-28')).toBe(true);
  });
  it('formats elapsed time', () => {
    expect(clock(185_000)).toBe('3:05');
    expect(clock(3_725_000)).toBe('1:02:05');
  });
});

describe('logging', () => {
  const start = startSession('upper', UPPER.exercises, [], new Date(2026, 11, 16, 12));
  const first = start.exercises[0]!.id;
  it('tells true rest from set-to-set time', () => {
    let s = logSet(start, first, draft, 1_000_000);
    expect(s.exercises[0]!.sets[0]!.restKind).toBeNull();
    s = startNextSet(s, 1_090_000);
    s = logSet(s, first, draft, 1_130_000);
    expect(s.exercises[0]!.sets[1]).toMatchObject({ restKind: 'rest', restSeconds: 90 });
    s = logSet(s, first, draft, 1_250_000);
    expect(s.exercises[0]!.sets[2]).toMatchObject({ restKind: 'set-to-set', restSeconds: 120 });
  });
  it('takes back the last set and puts the stopwatch back', () => {
    const one = logSet(start, first, draft, 1_000_000);
    expect(undoLog(one)).toMatchObject({ rest: null, position: 0 });
    const running = logSet(one, first, { segments: [seg({ weight: 55 })], note: null }, 1_100_000);
    const back = undoLog(running);
    expect(back.rest).toEqual({ since: 1_000_000, endedAt: null });
    expect(back.exercises[0]!.draft!.segments[0]!.weight).toBe(55);
    const rested = startNextSet(one, 1_090_000);
    expect(undoLog(logSet(rested, first, draft, 1_130_000)).rest).toEqual(rested.rest);
    // Undoing the set that moved on returns to its exercise.
    const third = logSet(running, first, draft, 1_200_000);
    expect(third.position).toBe(1);
    expect(undoLog(third).position).toBe(0);
  });
  it('moves on after the last planned set', () => {
    let s = start;
    for (let i = 1; i <= 3; i++) s = logSet(s, first, draft, i * 1000);
    expect(s.position).toBe(1);
  });
  it('finishing drops exercises that were not done', () => {
    const done = finishSession(logSet(start, first, draft, 1), new Date());
    expect(done.exercises).toHaveLength(1);
    expect(done).toMatchObject({ status: 'done', rest: null });
  });
});

describe('prefill', () => {
  const last = session(1, null, { 'smith-bench': [set(seg({ platesPerSide: [25, 10], reps: 9 })), set(seg({ plateWeightTotal: 60, reps: null }))] });
  const now = startSession('upper', UPPER.exercises, [last], new Date(2026, 11, 16));
  const entry = now.exercises[0]!;
  const prev = lastTime([last], 'smith-bench');
  it('copies the same set from last time', () => {
    expect(prefill(bench, entry, prev).segments).toEqual([seg({ platesPerSide: [25, 10], reps: 9 })]);
  });
  it('turns totals into plates and fills missing reps', () => {
    const one = { ...entry, sets: [set(seg({ platesPerSide: [25, 10], reps: 7 }))] };
    expect(prefill(bench, one, prev).segments).toEqual([seg({ platesPerSide: [25, 5], reps: 7 })]);
  });
  it('works with no history', () => {
    expect(prefill(pulldown, entry, null).segments[0]).toMatchObject({ weight: 20, reps: 8, toFailure: true });
  });
});

describe('progress', () => {
  const p = (w: number, reps = 0) => [set(seg({ weight: w, reps }))];
  const sessions = [
    session(1, null, { 'lat-pulldown': p(80) }),
    session(2, '2026-11-02', { 'lat-pulldown': p(100) }),
    session(3, '2026-11-04', { 'lat-pulldown': p(99), 'smith-bench': [set(seg({ platesPerSide: [25] }))] }),
    session(4, '2026-11-10', { 'lat-pulldown': p(117) }),
  ];
  it('keeps undated sessions in session order but out of weeks', () => {
    const points = exercisePoints(sessions, pulldown);
    expect(points).toHaveLength(4);
    const weeks = weeklyPoints(points);
    expect(weeks.map((w) => [w.key, w.sets[0]!.e1rm])).toEqual([['2026-11-02', 100], ['2026-11-09', 117]]);
  });
  it('leaves unconfirmed sets out of overall strength', () => {
    const odd = session(5, '2026-11-17', { 'lat-pulldown': [{ ...p(400)[0]!, uncertain: 'Double the usual' }] });
    expect(strengthIndex([...sessions, odd], [pulldown])).toEqual(strengthIndex(sessions, [pulldown]));
    expect(exercisePoints([odd], pulldown)[0]!.sets[0]!.e1rm).toBe(400);
  });
  it('indexes against the first two sessions and needs three', () => {
    const index = strengthIndex(sessions, [bench, pulldown]);
    expect(index.map((w) => [w.week, Math.round(w.index)])).toEqual([['2026-11-02', 111], ['2026-11-09', 130]]);
  });
});
