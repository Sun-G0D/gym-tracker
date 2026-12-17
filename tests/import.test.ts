import 'fake-indexeddb/auto';
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { estimateDates } from '../src/import/estimate';
import { extractJson, matchNames, parseFile, type FileSession } from '../src/import/format';
import { aiInstructions } from '../src/import/instructions';
import { makeBackup, restoreBackup, saveImport, toCsv } from '../src/import/store';
import { compareSets, setStrength } from '../src/lib/calc';
import { GymDb } from '../src/lib/db';
import { LIBRARY } from '../src/lib/library';
import { logSet, startSession } from '../src/lib/workout';
import { bench, seg } from './helpers';

const instructions = aiInstructions(LIBRARY);
const example = /```json\s*([\s\S]*?)```/.exec(instructions)![1]!;
const sample = () => JSON.parse(example);
const errorsOf = (data: unknown) => {
  const r = parseFile(JSON.stringify(data));
  return r.ok ? [] : r.errors;
};
const sessionsOf = (text: string): FileSession[] => {
  const r = parseFile(text);
  if (!r.ok) throw new Error(r.errors.join('\n'));
  return r.file.sessions;
};
let dbs = 0;
const freshDb = () => new GymDb(`test-${++dbs}`);

describe('reading a file', () => {
  it('accepts the example we give to AIs, in a code fence with chatter', () => {
    expect(parseFile(`Here you go!\n\`\`\`json\n${example}\n\`\`\`\nAnything else?`).ok).toBe(true);
    expect(extractJson(`Sure: {"a":{"b":1}} done`)).toBe('{"a":{"b":1}}');
  });
  it('lists every known exercise in the instructions', () => {
    for (const e of LIBRARY) expect(instructions).toContain(`${e.name} (${e.equipment})`);
    expect(instructions).not.toContain('{{');
  });
  it('explains broken input', () => {
    expect(parseFile('')).toMatchObject({ ok: false });
    expect(parseFile('{"format":"gym-log","ver')).toMatchObject({ ok: false, errors: [expect.stringContaining('not complete JSON')] });
    expect(errorsOf({ hello: 1 })[0]).toContain('not a gym-log file');
    expect(errorsOf({ ...sample(), version: 2 })[0]).toContain('version 2');
  });
  it('names the session, exercise and set', () => {
    const data = sample();
    delete data.sessions[0].exercises[0].sets[0].segments[0].reps;
    expect(errorsOf(data)).toEqual(['Session D3, Smith bench press, set 1: "reps" is missing. Use null if the notes do not say.']);
    const dated = sample();
    dated.sessions[0].date = '2026-02-30';
    expect(errorsOf(dated)[0]).toContain('Session D3: "date"');
    const twice = sample();
    twice.sessions.push(twice.sessions[0]);
    expect(errorsOf(twice)[0]).toContain('used twice');
  });
});

describe('saving', () => {
  it('matches names loosely and creates the rest', async () => {
    const data = sample();
    data.sessions[0].exercises[0].name = 'smith  Bench-Press';
    data.sessions[0].exercises[1].name = 'Spider curl';
    const { fresh } = matchNames(sessionsOf(JSON.stringify(data)), LIBRARY);
    expect(fresh.map((f) => f.name)).toEqual(['Spider curl']);

    const db = freshDb();
    await saveImport(db, sessionsOf(JSON.stringify(data)), { [fresh[0]!.key]: 'db-curl' }, 'skip');
    expect((await db.sessions.get('upper-d3'))!.exercises.map((e) => e.exerciseId)).toEqual(['smith-bench', 'db-curl']);
    expect(await db.exercises.count()).toBe(LIBRARY.length);
  });
  it('does not duplicate on a second import', async () => {
    const db = freshDb();
    expect(await saveImport(db, sessionsOf(example), {}, 'skip')).toEqual({ added: 1, replaced: 0, skipped: 0 });
    expect(await saveImport(db, sessionsOf(example), {}, 'skip')).toEqual({ added: 0, replaced: 0, skipped: 1 });
    expect(await saveImport(db, sessionsOf(example), {}, 'replace')).toEqual({ added: 0, replaced: 1, skipped: 0 });
    expect(await db.sessions.count()).toBe(1);
  });
  it('saves nothing if any part fails', async () => {
    const db = freshDb();
    const good = sessionsOf(example);
    const bad = { ...good[0]!, id: undefined as unknown as string };
    await expect(saveImport(db, [...good, bad], {}, 'skip')).rejects.toThrow();
    expect(await db.sessions.count()).toBe(0);
  });
  it('restores a backup exactly, including a workout in progress', async () => {
    const a = freshDb();
    await saveImport(a, sessionsOf(example), {}, 'skip');
    await a.exercises.update('smith-bench', { barWeight: 20 });
    const t = (await a.templates.get('upper'))!;
    let live = startSession('upper', t.exercises, await a.sessions.toArray(), new Date());
    live = logSet(live, live.exercises[0]!.id, { segments: [seg({ platesPerSide: [45] })], note: 'x' }, Date.now());
    live.exercises[1]!.draft = { segments: [seg({ weight: 92.5 })], note: null };
    await a.sessions.add(live);

    const text = JSON.stringify(await makeBackup(a, new Date()));
    const r = parseFile(text);
    if (!r.ok) throw new Error(r.errors.join());
    const b = freshDb();
    await restoreBackup(b, r.file);
    for (const table of ['sessions', 'exercises', 'templates', 'settings'] as const)
      expect(await b.table(table).toArray()).toEqual(await a.table(table).toArray());
  });
  it('estimates dates backwards per workout type', () => {
    const s = (order: number, type: 'upper' | 'lower', date: string | null = null) => ({ order, type, date, dateEstimated: false });
    const out = estimateDates([s(1, 'upper'), s(2, 'upper'), s(1, 'lower'), s(9, 'lower', '2026-01-01')], '2026-03-02', 4);
    expect(out.map((x) => [x.date, x.dateEstimated])).toEqual([['2026-02-26', true], ['2026-03-02', true], ['2026-03-02', true], ['2026-01-01', false]]);
  });
  it('exports CSV that spreadsheets will not run as formulas', async () => {
    const db = freshDb();
    const s = sessionsOf(example);
    s[0]!.exercises[0]!.sets[0]!.note = '=1+1, "hi"';
    await saveImport(db, s, {}, 'skip');
    const csv = toCsv(await db.sessions.toArray(), await db.exercises.toArray());
    expect(csv).toContain(`"'=1+1, ""hi"""`);
    expect(csv.split('\r\n')).toHaveLength(5);
  });
});

/** The real log stays on this computer, so these only run where it exists. */
const path = 'history/upper-history.json';
describe.skipIf(!existsSync(path))('the 12 logged upper sessions', () => {
  const sessions = existsSync(path) ? sessionsOf(readFileSync(path, 'utf8')) : [];
  const sets = sessions.flatMap((s) => s.exercises.flatMap((e) => e.sets));
  const benchSet = (day: number, i: number) =>
    setStrength(sessions[day - 1]!.exercises.find((e) => e.name === 'Smith bench press')!.sets[i]!, bench)!;

  it('are complete', () => {
    expect(sessions).toHaveLength(12);
    expect(sessions.flatMap((s) => s.exercises)).toHaveLength(84);
    expect(sets).toHaveLength(240);
    expect(sets.filter((s) => s.segments[0]!.reps === null)).toHaveLength(9);
    expect(sessions.every((s) => s.date === null)).toBe(true);
    expect(sessions.filter((s) => s.exercises.some((e) => !e.sets.length)).map((s) => s.label)).toEqual(['D7', 'D8']);
    expect(matchNames(sessions, LIBRARY).fresh).toEqual([]);
  });
  it('keep every original line', () => {
    const lines = readFileSync('upper-log.txt', 'utf8').split(/\r?\n/).map((l) => l.trim()).filter((l) => /^\d/.test(l));
    expect(sets.map((s) => s.raw)).toEqual(lines);
  });
  it('give the expected strength', () => {
    expect(benchSet(12, 0)).toMatchObject({ weight: 80, reps: 9, e1rm: expect.closeTo(104, 5) });
    expect(benchSet(2, 0)).toMatchObject({ weight: 60, reps: 8, e1rm: expect.closeTo(76, 5) });
    expect(compareSets(benchSet(11, 0), benchSet(12, 0))).toEqual({ kind: 'reps', delta: 1 });
    expect(compareSets(benchSet(11, 2), benchSet(12, 2))).toEqual({ kind: 'e1rm', delta: expect.closeTo(1.667, 2) });
  });
  it('flag what could not be read for certain', () => {
    const flagged = sets.filter((s) => s.uncertain).map((s) => s.raw);
    expect(flagged).toContain('25 f7 ^f1');
    expect(flagged).toContain('25x2  10x2 f5 -20');
    expect(flagged).toContain('20x1 30x5');
    expect(flagged).toHaveLength(9 + 3 + 2);
  });
});
