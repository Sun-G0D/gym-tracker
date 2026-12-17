import { isDate } from '../lib/dates';
import { makeExercise } from '../lib/library';
import type {
  Draft,
  Equipment,
  Exercise,
  RestClock,
  RestKind,
  Segment,
  Session,
  SessionExercise,
  SetEntry,
  Settings,
  Side,
  Template,
  WorkoutType,
} from '../lib/types';
import { uid } from '../lib/workout';

export const FORMAT = 'gym-log';
export const VERSION = 1;

/** Exercises travel by name, so files from other sources need no knowledge of our ids. */
export interface FileExercise {
  name: string;
  equipment: Equipment;
  setup: string | null;
  note: string | null;
  sets: SetEntry[];
  id?: string;
  plannedSets?: number;
  draft?: Draft | null;
}

export interface FileSession extends Omit<Session, 'exercises'> {
  exercises: FileExercise[];
}

export interface GymFile {
  format: typeof FORMAT;
  version: typeof VERSION;
  unit: 'lb';
  sessions: FileSession[];
  /** Present only in full backups. */
  backup?: { exportedAt: string; exercises: Exercise[]; templates: Template[]; settings: Settings };
}

export type ParseResult = { ok: true; file: GymFile } | { ok: false; errors: string[] };

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;

const TYPES: WorkoutType[] = ['upper', 'lower', 'custom'];
const EQUIPMENT: Equipment[] = ['smith', 'dumbbell', 'cable', 'machine'];
const SIDES: Side[] = ['both', 'left', 'right'];
const REST: RestKind[] = ['rest', 'set-to-set'];
const MAX_ERRORS = 20;

/** Pulls the JSON out of a chat reply that may wrap it in a code fence or a sentence. */
export function extractJson(text: string): string {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(text);
  const body = (fenced?.[1] ?? text).trim();
  const start = body.indexOf('{');
  const end = body.lastIndexOf('}');
  return start >= 0 && end > start ? body.slice(start, end + 1) : body;
}

export function parseFile(text: string): ParseResult {
  if (!text.trim()) return { ok: false, errors: ['There is nothing to import. Paste the JSON or choose a file.'] };
  let data: unknown;
  try {
    data = JSON.parse(extractJson(text));
  } catch {
    return {
      ok: false,
      errors: ['This is not complete JSON. Copy the whole reply, from the first { to the last }, and try again.'],
    };
  }
  return validate(data);
}

export function validate(data: unknown): ParseResult {
  const errors: string[] = [];
  const fail = (where: string, what: string) => void errors.push(where ? `${where}: ${what}` : what);

  if (!isObj(data) || data.format !== FORMAT)
    return { ok: false, errors: [`This is not a gym-log file. It needs "format": "${FORMAT}".`] };
  if (data.version !== VERSION)
    return {
      ok: false,
      errors: [`This file is version ${JSON.stringify(data.version) ?? 'missing'}. This app reads version ${VERSION}.`],
    };
  if (data.unit !== 'lb') return { ok: false, errors: ['"unit" must be "lb".'] };
  if (!Array.isArray(data.sessions)) return { ok: false, errors: ['The "sessions" list is missing.'] };

  const text = (v: unknown, where: string, field: string): string | null => {
    if (v === undefined || v === null || v === '') return null;
    if (typeof v === 'string') return v;
    if (typeof v === 'number') return String(v);
    fail(where, `"${field}" must be text.`);
    return null;
  };
  const oneOf = <T extends string>(v: unknown, list: T[], where: string, field: string): T => {
    if (list.includes(v as T)) return v as T;
    fail(where, `"${field}" must be ${list.join(', ')}${v === undefined ? ', but it is missing' : ''}.`);
    return list[0]!;
  };

  const readSegment = (v: unknown, equipment: Equipment, where: string): Segment => {
    const seg: Segment = { reps: null, toFailure: null, extraReps: 0, side: 'both' };
    if (!isObj(v)) {
      fail(where, 'each segment must be an object.');
      return seg;
    }
    if (equipment === 'smith') {
      if (Array.isArray(v.platesPerSide) && v.platesPerSide.every(isNum)) {
        seg.platesPerSide = (v.platesPerSide as number[]).filter((p) => p > 0).sort((a, b) => b - a);
      } else if (isNum(v.plateWeightTotal)) seg.plateWeightTotal = v.plateWeightTotal;
      else fail(where, 'a Smith set needs "platesPerSide" (a list of numbers) or "plateWeightTotal".');
    } else if (isNum(v.weight)) seg.weight = v.weight;
    else if (v.weight !== null) fail(where, `"weight" must be a number${v.weight === undefined ? ', but it is missing' : ''}.`);

    if (isNum(v.reps)) seg.reps = v.reps;
    else if (v.reps === undefined) fail(where, '"reps" is missing. Use null if the notes do not say.');
    else if (v.reps !== null) fail(where, '"reps" must be a number or null.');

    if (typeof v.toFailure === 'boolean') seg.toFailure = v.toFailure;
    else if (v.toFailure === undefined) fail(where, '"toFailure" is missing.');
    else if (v.toFailure !== null) fail(where, '"toFailure" must be true or false.');

    if (isNum(v.extraReps)) seg.extraReps = v.extraReps;
    else if (v.extraReps !== undefined && v.extraReps !== null) fail(where, '"extraReps" must be a number.');
    if (v.side !== undefined) seg.side = oneOf(v.side, SIDES, where, 'side');
    return seg;
  };

  const readSegments = (v: unknown, equipment: Equipment, where: string): Segment[] => {
    if (!Array.isArray(v) || v.length === 0) {
      fail(where, '"segments" needs at least one entry.');
      return [];
    }
    return v.map((s) => readSegment(s, equipment, where));
  };

  const readSet = (v: unknown, equipment: Equipment, where: string): SetEntry => {
    const o = isObj(v) ? v : {};
    if (!isObj(v)) fail(where, 'must be an object.');
    if (o.restSeconds !== undefined && o.restSeconds !== null && !isNum(o.restSeconds))
      fail(where, '"restSeconds" must be a number.');
    return {
      id: typeof o.id === 'string' ? o.id : uid(),
      segments: readSegments(o.segments, equipment, where),
      loggedAt: text(o.loggedAt, where, 'loggedAt'),
      restSeconds: isNum(o.restSeconds) ? o.restSeconds : null,
      restKind: o.restKind ? oneOf(o.restKind, REST, where, 'restKind') : null,
      note: text(o.note, where, 'note'),
      raw: text(o.raw, where, 'raw'),
      uncertain: text(o.uncertain, where, 'uncertain'),
    };
  };

  const readExercise = (v: unknown, where: string, n: number): FileExercise => {
    const o = isObj(v) ? v : {};
    const name = typeof o.name === 'string' ? o.name.trim() : '';
    const at = `${where}, ${name || `exercise ${n}`}`;
    if (!name) fail(at, '"name" is missing.');
    const equipment = oneOf(o.equipment, EQUIPMENT, at, 'equipment');
    if (!Array.isArray(o.sets)) fail(at, 'the "sets" list is missing.');
    const sets = Array.isArray(o.sets) ? o.sets.map((s, i) => readSet(s, equipment, `${at}, set ${i + 1}`)) : [];
    const out: FileExercise = { name, equipment, setup: text(o.setup, at, 'setup'), note: text(o.note, at, 'note'), sets };
    if (typeof o.id === 'string') out.id = o.id;
    if (isNum(o.plannedSets)) out.plannedSets = o.plannedSets;
    if (isObj(o.draft))
      out.draft = { segments: readSegments(o.draft.segments, equipment, `${at}, draft`), note: text(o.draft.note, at, 'draft note') };
    return out;
  };

  const seen = new Set<string>();
  const sessions = data.sessions.map((v, i): FileSession => {
    const o = isObj(v) ? v : {};
    const label = text(o.label, `Session ${i + 1}`, 'label');
    const where = `Session ${label ?? i + 1}`;
    const id = typeof o.id === 'string' ? o.id.trim() : '';
    if (!id) fail(where, '"id" is missing.');
    else if (seen.has(id)) fail(where, `the id "${id}" is used twice. Each session needs its own.`);
    seen.add(id);
    if (o.date !== null && !(typeof o.date === 'string' && isDate(o.date)))
      fail(where, `"date" must be a real date as YYYY-MM-DD, or null${o.date === undefined ? '. It is missing' : ''}.`);
    if (!Array.isArray(o.exercises)) fail(where, 'the "exercises" list is missing.');
    return {
      id,
      label,
      order: isNum(o.order) ? o.order : i + 1,
      date: typeof o.date === 'string' ? o.date : null,
      dateEstimated: o.dateEstimated === true,
      type: oneOf(o.type, TYPES, where, 'type'),
      note: text(o.note, where, 'note'),
      startedAt: text(o.startedAt, where, 'startedAt'),
      finishedAt: text(o.finishedAt, where, 'finishedAt'),
      status: o.status === 'active' ? 'active' : 'done',
      position: isNum(o.position) ? o.position : 0,
      rest: isObj(o.rest) && isNum(o.rest.since) ? ({ since: o.rest.since, endedAt: isNum(o.rest.endedAt) ? o.rest.endedAt : null } satisfies RestClock) : null,
      exercises: Array.isArray(o.exercises) ? o.exercises.map((e, j) => readExercise(e, where, j + 1)) : [],
    };
  });

  const file: GymFile = { format: FORMAT, version: VERSION, unit: 'lb', sessions };
  if (data.backup !== undefined) {
    const b = data.backup;
    const okBackup =
      isObj(b) &&
      Array.isArray(b.exercises) &&
      b.exercises.every((e) => isObj(e) && typeof e.id === 'string' && typeof e.name === 'string' && EQUIPMENT.includes(e.equipment as Equipment) && isNum(e.barWeight) && isNum(e.step)) &&
      Array.isArray(b.templates) &&
      b.templates.every((t) => isObj(t) && typeof t.id === 'string' && Array.isArray(t.exercises)) &&
      isObj(b.settings);
    if (okBackup) file.backup = b as unknown as NonNullable<GymFile['backup']>;
    else fail('', 'The backup section is damaged.');
  }

  if (!errors.length) return { ok: true, file };
  const more = errors.length - MAX_ERRORS;
  return { ok: false, errors: more > 0 ? [...errors.slice(0, MAX_ERRORS), `And ${more} more.`] : errors };
}

/* ---------- Matching names to exercises ---------- */

const key = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, '');
/** Smith sets store plates and others store a weight, so they cannot share an exercise. */
const compatible = (a: Equipment, b: Equipment) => (a === 'smith') === (b === 'smith');
export const nameKey = (e: { name: string; equipment: Equipment }) => `${key(e.name)}|${e.equipment === 'smith' ? 'smith' : 'other'}`;

export interface NewName {
  key: string;
  name: string;
  equipment: Equipment;
  /** Existing exercises it could be merged into. */
  options: Exercise[];
}

export function matchNames(sessions: FileSession[], exercises: Exercise[]) {
  const known = new Map(exercises.map((e) => [nameKey(e), e.id]));
  const fresh = new Map<string, NewName>();
  for (const e of sessions.flatMap((s) => s.exercises)) {
    const k = nameKey(e);
    if (known.has(k) || fresh.has(k)) continue;
    fresh.set(k, { key: k, name: e.name, equipment: e.equipment, options: exercises.filter((x) => compatible(x.equipment, e.equipment)) });
  }
  return { known, fresh: [...fresh.values()] };
}

/** `choices` maps a new name's key to an existing exercise id. Names left out are created. */
export function toSessions(
  sessions: FileSession[],
  exercises: Exercise[],
  choices: Record<string, string> = {},
): { sessions: Session[]; created: Exercise[] } {
  const { known, fresh } = matchNames(sessions, exercises);
  const ids = new Map(known);
  const created: Exercise[] = [];
  for (const n of fresh) {
    const chosen = choices[n.key];
    if (chosen) ids.set(n.key, chosen);
    else {
      const bar = exercises.find((e) => e.equipment === 'smith')?.barWeight;
      const ex = { ...makeExercise(uid(), n.name, n.equipment), ...(bar !== undefined && { barWeight: bar }) };
      created.push(ex);
      ids.set(n.key, ex.id);
    }
  }
  return {
    created,
    sessions: sessions.map((s) => ({
      ...s,
      exercises: s.exercises.map(
        (e): SessionExercise => ({
          id: e.id ?? uid(),
          exerciseId: ids.get(nameKey(e))!,
          setup: e.setup,
          note: e.note,
          plannedSets: e.plannedSets ?? Math.max(3, e.sets.length),
          sets: e.sets,
          draft: e.draft ?? null,
        }),
      ),
    })),
  };
}

export function toFile(sessions: Session[], exercises: Exercise[]): GymFile {
  const byId = new Map(exercises.map((e) => [e.id, e]));
  return {
    format: FORMAT,
    version: VERSION,
    unit: 'lb',
    sessions: sessions.map((s) => ({
      ...s,
      exercises: s.exercises.map(({ exerciseId, ...e }) => {
        const ex = byId.get(exerciseId);
        return { name: ex?.name ?? 'Unknown exercise', equipment: ex?.equipment ?? 'machine', ...e };
      }),
    })),
  };
}
