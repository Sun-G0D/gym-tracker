import { useState } from 'react';
import type { Go } from '../App';
import { compareSets, setStrength } from '../lib/calc';
import { isDate } from '../lib/dates';
import { db } from '../lib/db';
import { changeText, sessionTitle, setText } from '../lib/format';
import type { Session, SetEntry } from '../lib/types';
import { lastTime, newSessionExercise, prefill, replaceExercise, totalSets, uid } from '../lib/workout';
import { ExercisePicker } from '../ui/ExercisePicker';
import { useExercises, useSessions } from '../ui/hooks';
import { SetSheet } from '../ui/SetSheet';
import { useToast } from '../ui/Toast';
import { usedWeights } from './Workout';

export function SessionDetail({ id, go }: { id: string; go: Go }) {
  const sessions = useSessions();
  const { list: exercises, byId } = useExercises();
  const toast = useToast();
  const [editing, setEditing] = useState<{ entryId: string; set: SetEntry; isNew: boolean } | null>(null);
  const [adding, setAdding] = useState(false);
  const session = sessions?.find((s) => s.id === id);
  if (!sessions || !exercises) return null;
  if (!session) return <p className="hint">This workout is no longer here.</p>;

  const save = (s: Session) => void db.sessions.put(s).catch(() => toast.show('This change could not be saved. Check that your phone has free space.'));
  const entry = editing && session.exercises.find((e) => e.id === editing.entryId);
  const ex = entry && byId.get(entry.exerciseId);
  const minutes = session.startedAt && session.finishedAt ? Math.round((Date.parse(session.finishedAt) - Date.parse(session.startedAt)) / 60000) : 0;

  return (
    <>
      <button className="quiet back" onClick={() => go({ name: 'history' })}>
        All workouts
      </button>
      <h1>{sessionTitle(session)}</h1>
      <p className="hint">
        {totalSets(session)} sets{minutes > 0 && ` in ${minutes} min`}
      </p>
      <label className="field">
        <span className="field-name">Date {session.dateEstimated && <small>estimated</small>}</span>
        <input className="text-input" type="date" value={session.date ?? ''} onChange={(e) => save({ ...session, date: isDate(e.target.value) ? e.target.value : null, dateEstimated: false })} />
      </label>

      {session.exercises.map((e) => {
        const x = byId.get(e.exerciseId);
        if (!x) return null;
        const prev = lastTime(sessions, e.exerciseId, session);
        return (
          <section key={e.id} className="detail-ex">
            <div className="ex-head">
              <h2>
                {x.name} {e.setup && <small>setup {e.setup}</small>}
              </h2>
              <button className="quiet" onClick={() => setEditing({ entryId: e.id, isNew: true, set: { id: uid(), ...prefill(x, e, prev), loggedAt: null, restSeconds: null, restKind: null, raw: null, uncertain: null } })}>
                Add set
              </button>
            </div>
            {!e.sets.length && <p className="hint">No sets recorded.</p>}
            <ol className="sets">
              {e.sets.map((set, i) => {
                const c = prev?.sets[i] ? compareSets(setStrength(prev.sets[i], x), setStrength(set, x)) : null;
                return (
                  <li key={set.id} className="done">
                    <button aria-label={`Edit set ${i + 1}: ${setText(set, x)}${set.uncertain ? ', needs checking' : c ? `, ${changeText(c)}` : ''}`} onClick={() => setEditing({ entryId: e.id, set, isNew: false })}>
                      <span className="n">{i + 1}</span>
                      <b>
                        {setText(set, x)}
                        {set.note && <small>{set.note}</small>}
                      </b>
                      {set.uncertain ? <span className="change check">Check</span> : c && <span className={c.delta > 0 ? 'change up' : 'change'}>{changeText(c)}</span>}
                    </button>
                  </li>
                );
              })}
            </ol>
          </section>
        );
      })}

      <div className="row end-actions">
        <button className="soft" onClick={() => setAdding(true)}>
          Add exercise
        </button>
        <button
          className="soft"
          onClick={async () => {
            await db.sessions.delete(session.id);
            go({ name: 'history' });
            toast.show('Workout deleted.', () => void db.sessions.put(session));
          }}
        >
          Delete workout
        </button>
      </div>

      {editing && entry && ex && (
        <SetSheet
          ex={ex}
          set={editing.set}
          title={`${ex.name}, set ${editing.isNew ? entry.sets.length + 1 : entry.sets.findIndex((s) => s.id === editing.set.id) + 1}`}
          recent={usedWeights(sessions, ex.id)}
          onClose={() => setEditing(null)}
          onSave={(set) => {
            save(replaceExercise(session, entry.id, (e) => ({ ...e, sets: editing.isNew ? [...e.sets, set] : e.sets.map((s) => (s.id === set.id ? set : s)) })));
            setEditing(null);
          }}
          {...(!editing.isNew && {
            onDelete: () => {
              save(replaceExercise(session, entry.id, (e) => ({ ...e, sets: e.sets.filter((s) => s.id !== editing.set.id) })));
              toast.show('Set deleted.', () => save(session));
              setEditing(null);
            },
          })}
        />
      )}
      {adding && (
        <ExercisePicker
          title="Add exercise"
          exercises={exercises}
          group={session.type === 'custom' ? 'any' : session.type}
          exclude={session.exercises.map((e) => e.exerciseId)}
          onClose={() => setAdding(false)}
          onPick={(ids) => {
            save({ ...session, exercises: [...session.exercises, ...ids.map((x) => ({ ...newSessionExercise(x, 3, []), setup: null }))] });
            setAdding(false);
          }}
        />
      )}
    </>
  );
}
