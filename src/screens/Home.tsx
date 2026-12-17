import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import type { Go } from '../App';
import { compareSets, setStrength } from '../lib/calc';
import { formatDate, localDate } from '../lib/dates';
import { db } from '../lib/db';
import { sessionTitle } from '../lib/format';
import type { Session, Template, WorkoutType } from '../lib/types';
import { chronological, lastTime, startSession, totalSets, uid } from '../lib/workout';
import { ExercisePicker } from '../ui/ExercisePicker';
import { isInstalled, isIos, useExercises, useSessions } from '../ui/hooks';

const BACKUP_EVERY = 6;

export function Home({ active, go, update }: { active: Session | null; go: Go; update: (() => void) | null }) {
  const sessions = useSessions();
  const { list: exercises, byId } = useExercises();
  const templates = useLiveQuery(() => db.templates.toArray());
  const settings = useLiveQuery(() => db.settings.get('settings'));
  const [picking, setPicking] = useState<'lower' | 'custom' | null>(null);
  if (!sessions || !exercises || !templates || !settings) return null;

  const begin = async (type: WorkoutType, list: Template['exercises']) => {
    const s = startSession(type, list, sessions, new Date());
    await db.sessions.add(s);
    go({ name: 'workout', id: s.id });
  };
  const upper = templates.find((t) => t.id === 'upper');
  const lower = templates.find((t) => t.id === 'lower');
  const saved = templates.filter((t) => t.type === 'custom');
  const names = (t: Template) => t.exercises.map((e) => byId.get(e.exerciseId)?.name).filter(Boolean).slice(0, 2).join(', ');

  const done = chronological(sessions.filter((s) => s.status === 'done'));
  const last = done.at(-1);
  const sinceBackup = done.filter((s) => !settings.lastBackupAt || !s.finishedAt || s.finishedAt > settings.lastBackupAt).length;
  const needsBackup = settings.lastBackupAt
    ? done.filter((s) => s.finishedAt && s.finishedAt > settings.lastBackupAt!).length >= BACKUP_EVERY
    : sinceBackup >= BACKUP_EVERY;

  let up = 0;
  let compared = 0;
  if (last) {
    for (const e of last.exercises) {
      const ex = byId.get(e.exerciseId);
      const prev = ex && lastTime(sessions, e.exerciseId, last);
      if (!ex || !prev) continue;
      e.sets.forEach((set, i) => {
        const c = compareSets(prev.sets[i] ? setStrength(prev.sets[i], ex) : null, setStrength(set, ex));
        if (!c) return;
        compared++;
        if (c.delta > 0) up++;
      });
    }
  }

  return (
    <div className="home">
      <header>
        <h1>{formatDate(localDate(new Date()))}</h1>
        {last && (
          <button className="last" onClick={() => go({ name: 'session', id: last.id })}>
            <b>
              Last workout: {sessionTitle(last)}
              {last.date && `, ${last.dateEstimated ? 'about ' : ''}${formatDate(last.date)}`}
            </b>
            <span>
              {compared > 0 ? `${up} of ${compared} sets up on the time before` : `${totalSets(last)} sets logged`}
            </span>
          </button>
        )}
        {!last && <p className="hint">Start a workout below. If you have old notes, import them under More so you can see what you lifted last time.</p>}
        {isIos() && !isInstalled() && !settings.installHintDismissed && (
          <div className="notice">
            <p>
              <b>Add this to your Home Screen before logging.</b> Tap Share, then Add to Home Screen, and open it from there. Workouts saved in Safari do not move across.
            </p>
            <button className="quiet" onClick={() => void db.settings.update('settings', { installHintDismissed: true })}>
              Hide this
            </button>
          </div>
        )}
        {needsBackup && (
          <button className="notice as-button" onClick={() => go({ name: 'more' })}>
            {settings.lastBackupAt ? `${sinceBackup} workouts since your last backup.` : 'Your workouts are only on this phone.'} <b>Save a backup</b>
          </button>
        )}
        {update && !active && (
          <button className="notice as-button" onClick={update}>
            A new version is ready. <b>Update now</b>
          </button>
        )}
      </header>

      <section className="starts" aria-label="Start a workout">
        {active ? (
          <button className="start resume" onClick={() => go({ name: 'workout', id: active.id })}>
            <b>Resume {sessionTitle(active).toLowerCase()}</b>
            <span>
              {totalSets(active)} {totalSets(active) === 1 ? 'set' : 'sets'} logged
              {active.date && active.date !== localDate(new Date()) && `, started ${formatDate(active.date)}`}
            </span>
          </button>
        ) : (
          <>
            <button className="start d45" onClick={() => upper && void begin('upper', upper.exercises)}>
              <b>Upper</b>
              <span>{upper && names(upper)}</span>
            </button>
            <button className="start d25" onClick={() => (lower ? void begin('lower', lower.exercises) : setPicking('lower'))}>
              <b>Lower</b>
              <span>{lower ? names(lower) : 'Choose your exercises the first time'}</span>
            </button>
            {saved.map((t) => (
              <button key={t.id} className="start" onClick={() => void begin('custom', t.exercises)}>
                <b>{t.name}</b>
                <span>{names(t)}</span>
              </button>
            ))}
            <button className="start d10" onClick={() => setPicking('custom')}>
              <b>Custom</b>
              <span>Pick as you go</span>
            </button>
          </>
        )}
      </section>

      {picking && (
        <ExercisePicker
          title={picking === 'lower' ? 'Your lower day' : 'Custom workout'}
          exercises={exercises}
          group={picking === 'lower' ? 'lower' : 'any'}
          multiple={{
            action: picking === 'lower' ? 'Save and start' : 'Start',
            hint: picking === 'lower' ? 'Tap exercises in the order you do them. They will load every time you choose Lower.' : 'Tap exercises in the order you want. You can add more later.',
          }}
          onClose={() => setPicking(null)}
          onPick={async (ids) => {
            const list = ids.map((exerciseId) => ({ exerciseId, sets: 3 }));
            if (picking === 'lower') await db.templates.put({ id: 'lower', name: 'Lower', type: 'lower', exercises: list });
            setPicking(null);
            await begin(picking, list);
          }}
        />
      )}
    </div>
  );
}

export const customTemplate = (name: string, exercises: Template['exercises']): Template => ({ id: uid(), name, type: 'custom', exercises });
