import { segmentWeight, setStrength } from '../lib/calc';
import { localDate } from '../lib/dates';
import type { GymDb } from '../lib/db';
import type { Exercise, Session } from '../lib/types';
import { chronological } from '../lib/workout';
import { toFile, toSessions, type FileSession, type GymFile } from './format';

/** Saves everything or nothing. */
export async function saveImport(
  db: GymDb,
  sessions: FileSession[],
  choices: Record<string, string>,
  onDuplicate: 'skip' | 'replace',
): Promise<{ added: number; replaced: number; skipped: number }> {
  return db.transaction('rw', db.sessions, db.exercises, async () => {
    const existing = new Set(await db.sessions.toCollection().primaryKeys());
    const wanted = onDuplicate === 'skip' ? sessions.filter((s) => !existing.has(s.id)) : sessions;
    const result = toSessions(wanted, await db.exercises.toArray(), choices);
    // An imported workout is history, never something to resume.
    const done = result.sessions.map((s): Session => ({ ...s, status: 'done', rest: null }));
    await db.exercises.bulkAdd(result.created);
    await db.sessions.bulkPut(done);
    const replaced = wanted.filter((s) => existing.has(s.id)).length;
    return { added: wanted.length - replaced, replaced, skipped: sessions.length - wanted.length };
  });
}

export async function makeBackup(db: GymDb, now: Date): Promise<GymFile> {
  const [sessions, exercises, templates, settings] = await Promise.all([
    db.sessions.toArray(),
    db.exercises.toArray(),
    db.templates.toArray(),
    db.settings.get('settings'),
  ]);
  return {
    ...toFile(chronological(sessions), exercises),
    backup: { exportedAt: now.toISOString(), exercises, templates, settings: settings! },
  };
}

export async function restoreBackup(db: GymDb, file: GymFile): Promise<void> {
  const b = file.backup;
  if (!b) throw new Error('Not a full backup');
  const { sessions, created } = toSessions(file.sessions, b.exercises);
  await db.transaction('rw', db.sessions, db.exercises, db.templates, db.settings, async () => {
    await Promise.all([db.sessions.clear(), db.exercises.clear(), db.templates.clear(), db.settings.clear()]);
    await db.exercises.bulkAdd([...b.exercises, ...created]);
    await db.templates.bulkAdd(b.templates);
    await db.settings.add({ ...b.settings, id: 'settings' });
    await db.sessions.bulkAdd(sessions);
  });
}

const cell = (v: unknown) => {
  const s = v === null || v === undefined ? '' : String(v);
  // A leading = + - @ would run as a formula in a spreadsheet.
  const safe = typeof v === 'string' && /^[=+\-@]/.test(s) ? `'${s}` : s;
  return /[",\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
};

export function toCsv(sessions: Session[], exercises: Exercise[]): string {
  const byId = new Map(exercises.map((e) => [e.id, e]));
  const rows: unknown[][] = [
    ['session', 'date', 'date_estimated', 'type', 'exercise', 'equipment', 'setup', 'set', 'segment', 'side', 'weight_lb', 'reps', 'to_failure', 'extra_reps', 'est_1rm_lb', 'rest_seconds', 'rest_kind', 'note', 'original_text'],
  ];
  for (const s of chronological(sessions)) {
    for (const e of s.exercises) {
      const ex = byId.get(e.exerciseId);
      if (!ex) continue;
      e.sets.forEach((set, i) =>
        set.segments.forEach((seg, j) => {
          const strength = j === 0 ? setStrength(set, ex) : null;
          rows.push([s.label ?? '', s.date, s.dateEstimated, s.type, ex.name, ex.equipment, e.setup, i + 1, j + 1, seg.side, segmentWeight(seg, ex), seg.reps, seg.toFailure, seg.extraReps, strength && Math.round(strength.e1rm * 10) / 10, j === 0 ? set.restSeconds : null, j === 0 ? set.restKind : null, set.note, set.raw]);
        }),
      );
    }
  }
  return rows.map((r) => r.map(cell).join(',')).join('\r\n');
}

export const backupName = (now: Date) => `gym-backup-${localDate(now)}.json`;
export const csvName = (now: Date) => `gym-sets-${localDate(now)}.csv`;
