import { useEffect, useMemo, useRef, useState } from 'react';
import type { Go } from '../App';
import { compareSets, setStrength } from '../lib/calc';
import { clock } from '../lib/dates';
import { db } from '../lib/db';
import { clearMirror, mirror } from '../lib/live';
import { changeText, segmentText, sessionTitle, setText } from '../lib/format';
import type { Draft, Exercise, Session, SetEntry } from '../lib/types';
import { finishSession, lastLogged, lastTime, logSet, newSessionExercise, prefill, replaceExercise, startNextSet, totalSets, undoLog } from '../lib/workout';
import { ExercisePicker } from '../ui/ExercisePicker';
import { useExercises, useNow, useSessions, useWakeLock } from '../ui/hooks';
import { ListEditor, move } from '../ui/ListEditor';
import { isComplete, SetForm } from '../ui/SetForm';
import { SetSheet } from '../ui/SetSheet';
import { Sheet } from '../ui/Sheet';
import { useToast } from '../ui/Toast';
import { customTemplate } from './Home';

type Open = { kind: 'set'; index: number } | { kind: 'swap' | 'add' | 'list' | 'finish' } | null;

export function usedWeights(sessions: Session[], exerciseId: string): number[] {
  const all = sessions.flatMap((s) => s.exercises.filter((e) => e.exerciseId === exerciseId).flatMap((e) => e.sets.flatMap((x) => x.segments)));
  return [...new Set(all.flatMap((s) => (s.weight === undefined ? [] : [s.weight])))];
}

export function Workout({ id, go }: { id: string; go: Go }) {
  const [session, setSession] = useState<Session | null>(null);
  const sessions = useSessions();
  const { list: exercises, byId } = useExercises();
  const toast = useToast();
  const [open, setOpen] = useState<Open>(null);
  const leaving = useRef(false);
  useWakeLock();

  useEffect(() => {
    void db.sessions.get(id).then((s) => (s ? setSession(s) : go({ name: 'home' })));
    // Loaded once. From here this screen owns the workout and writes every change.
  }, [id]);

  const save = (next: Session) => {
    if (leaving.current) return;
    setSession(next);
    mirror(next);
    db.sessions.put(next).catch(() => toast.show('This change could not be saved. Check that your phone has free space.'));
  };
  const change = (next: Session) => {
    toast.clear();
    save(next);
  };

  if (!session || !sessions || !exercises) return null;
  const entry = session.exercises[session.position];
  const ex = entry && byId.get(entry.exerciseId);
  const finished = session.exercises.length > 0 && session.exercises.every((e) => e.sets.length >= e.plannedSets);

  const finish = async () => {
    leaving.current = true;
    if (totalSets(session)) await db.sessions.put(finishSession(session, new Date()));
    else await db.sessions.delete(session.id);
    clearMirror();
    go(totalSets(session) ? { name: 'session', id: session.id } : { name: 'home' });
  };
  const discard = async () => {
    leaving.current = true;
    await db.sessions.delete(session.id);
    clearMirror();
    go({ name: 'home' });
    toast.show('Workout deleted.', () => void db.sessions.put(session));
  };
  const addExercises = (ids: string[]) => {
    const added = ids.map((x) => newSessionExercise(x, 3, sessions));
    change({ ...session, exercises: [...session.exercises, ...added], position: session.exercises.length });
    setOpen(null);
  };

  return (
    <div className="workout">
      <header className="w-head">
        <button className="quiet" onClick={() => go({ name: 'home' })}>
          Home
        </button>
        <h1>{sessionTitle(session)}</h1>
        <button className="quiet" onClick={() => (finished ? void finish() : setOpen({ kind: 'finish' }))}>
          Finish
        </button>
      </header>
      <Strip session={session} byId={byId} onSelect={(position) => change({ ...session, position })} onEdit={() => setOpen({ kind: 'list' })} />

      {entry && ex ? (
        <Current
          key={entry.id}
          session={session}
          sessions={sessions}
          ex={ex}
          byId={byId}
          change={change}
          onSwap={() => setOpen({ kind: 'swap' })}
          onEditSet={(index) => setOpen({ kind: 'set', index })}
          onFinish={() => void finish()}
          finished={finished}
        />
      ) : (
        <div className="w-main empty">
          <p>No exercises yet.</p>
          <button className="primary" onClick={() => setOpen({ kind: 'add' })}>
            Add exercise
          </button>
        </div>
      )}

      {open?.kind === 'set' && entry && ex && entry.sets[open.index] && (
        <SetSheet
          ex={ex}
          set={entry.sets[open.index]!}
          title={`${ex.name}, set ${open.index + 1}`}
          recent={usedWeights(sessions, ex.id)}
          onClose={() => setOpen(null)}
          onSave={(set) => {
            change(replaceExercise(session, entry.id, (e) => ({ ...e, sets: e.sets.map((x) => (x.id === set.id ? set : x)) })));
            setOpen(null);
          }}
          onDelete={() => {
            change(replaceExercise(session, entry.id, (e) => ({ ...e, sets: e.sets.filter((_, i) => i !== open.index) })));
            toast.show('Set deleted.', () => save(session));
            setOpen(null);
          }}
        />
      )}
      {open?.kind === 'swap' && entry && ex && (
        <ExercisePicker
          title={`Swap ${ex.name}`}
          exercises={exercises}
          group={ex.group}
          suggest={ex.swapId}
          exclude={session.exercises.map((e) => e.exerciseId)}
          onClose={() => setOpen(null)}
          onPick={([pick]) => {
            if (!pick) return;
            const left = Math.max(1, entry.plannedSets - entry.sets.length);
            const added = newSessionExercise(pick, entry.sets.length ? left : entry.plannedSets, sessions);
            const at = session.position;
            // Sets already done stay with the exercise they were done on.
            const list = entry.sets.length
              ? [...session.exercises.slice(0, at), { ...entry, plannedSets: entry.sets.length, draft: null }, added, ...session.exercises.slice(at + 1)]
              : session.exercises.map((e, i) => (i === at ? added : e));
            change({ ...session, exercises: list, position: entry.sets.length ? at + 1 : at });
            setOpen(null);
          }}
        />
      )}
      {open?.kind === 'add' && (
        <ExercisePicker
          title="Add exercise"
          exercises={exercises}
          group={session.type === 'custom' ? 'any' : session.type}
          exclude={session.exercises.map((e) => e.exerciseId)}
          multiple={{ action: 'Add' }}
          onClose={() => setOpen(null)}
          onPick={addExercises}
        />
      )}
      {open?.kind === 'list' && (
        <ListSheet session={session} byId={byId} change={change} onAdd={() => setOpen({ kind: 'add' })} onClose={() => setOpen(null)} undo={(text) => toast.show(text, () => save(session))} />
      )}
      {open?.kind === 'finish' && (
        <Sheet
          title="Finish workout?"
          onClose={() => setOpen(null)}
          footer={
            <>
              <button className="soft" onClick={() => void discard()}>
                Delete workout
              </button>
              <button className="primary" disabled={!totalSets(session)} onClick={() => void finish()}>
                Finish
              </button>
            </>
          }
        >
          <p>
            {totalSets(session)
              ? `You logged ${totalSets(session)} ${totalSets(session) === 1 ? 'set' : 'sets'}. Exercises without sets are left out.`
              : 'No sets logged yet, so there is nothing to save.'}
          </p>
        </Sheet>
      )}
    </div>
  );
}

function Strip({ session, byId, onSelect, onEdit }: { session: Session; byId: Map<string, Exercise>; onSelect: (i: number) => void; onEdit: () => void }) {
  const current = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const el = current.current;
    el?.parentElement?.scrollTo({ left: el.offsetLeft - 16, behavior: 'smooth' });
  }, [session.position, session.exercises.length]);
  return (
    <div className="strip" role="group" aria-label="Exercises">
      {session.exercises.map((e, i) => (
        <button key={e.id} ref={i === session.position ? current : null} aria-current={i === session.position ? 'true' : undefined} data-done={e.sets.length >= e.plannedSets} onClick={() => onSelect(i)}>
          {byId.get(e.exerciseId)?.name}
          <small>
            {e.sets.length}/{e.plannedSets}
          </small>
        </button>
      ))}
      <button className="edit" onClick={onEdit}>
        Edit list
      </button>
    </div>
  );
}

interface CurrentProps {
  session: Session;
  sessions: Session[];
  ex: Exercise;
  byId: Map<string, Exercise>;
  change: (s: Session) => void;
  onSwap: () => void;
  onEditSet: (index: number) => void;
  onFinish: () => void;
  finished: boolean;
}

function Current({ session, sessions, ex, byId, change, onSwap, onEditSet, onFinish, finished }: CurrentProps) {
  const entry = session.exercises[session.position]!;
  const last = useMemo(() => lastTime(sessions, ex.id, session), [sessions, ex.id, session.id]);
  const recent = useMemo(() => usedWeights(sessions, ex.id), [sessions, ex.id]);
  const draft: Draft = entry.draft ?? prefill(ex, entry, last);
  const n = entry.sets.length + 1;
  const complete = entry.sets.length >= entry.plannedSets;
  const rows = Math.max(entry.plannedSets, entry.sets.length);
  const nextUp = session.exercises.findIndex((e) => e.sets.length < e.plannedSets);
  const ready = isComplete(draft, ex);

  const log = () => change(logSet(session, entry.id, draft, Date.now()));
  const resting = session.rest !== null && session.rest.endedAt === null;
  const summary = draft.segments.length > 1 ? setText(draft, ex) : segmentText(draft.segments[0]!, ex);

  return (
    <>
      <div className="w-main">
        <div className="ex-head">
          <h2>{ex.name}</h2>
          <label className="setup">
            Setup
            <input
              value={entry.setup ?? ''}
              placeholder="None"
              onChange={(e) => change(replaceExercise(session, entry.id, (x) => ({ ...x, setup: e.target.value || null })))}
            />
          </label>
          <button className="quiet" onClick={onSwap}>
            Swap
          </button>
        </div>

        <ol className="sets">
          {Array.from({ length: rows }, (_, i) => {
            const set = entry.sets[i];
            const prev = last?.sets[i];
            if (set) return <LoggedSet key={set.id} n={i + 1} set={set} prev={prev} ex={ex} onEdit={() => onEditSet(i)} />;
            return (
              <li key={i} aria-current={i === n - 1 ? 'step' : undefined}>
                <span className="n">{i + 1}</span>
                <span className="was">{prev ? `Last: ${setText(prev, ex)}${prev.segments[0]?.toFailure ? ', failure' : ''}` : 'No earlier set'}</span>
              </li>
            );
          })}
        </ol>

        {complete ? (
          <button className="soft wide" onClick={() => change(replaceExercise(session, entry.id, (e) => ({ ...e, plannedSets: e.sets.length + 1 })))}>
            Add another set
          </button>
        ) : (
          <SetForm key={`${entry.id}-${n}`} ex={ex} value={draft} recent={recent} onChange={(d) => change(replaceExercise(session, entry.id, (e) => ({ ...e, draft: d })))} />
        )}
      </div>

      <div className={`dock${resting ? ' resting' : ''}`}>
        <RestReadout session={session} onUndo={() => change(undoLog(session))} />
        {finished ? (
          <button className="primary" onClick={onFinish}>
            Finish workout
          </button>
        ) : complete ? (
          <button className="primary" onClick={() => change({ ...session, position: nextUp })}>
            Go to {byId.get(session.exercises[nextUp]!.exerciseId)?.name}
          </button>
        ) : resting ? (
          <div className="dock-row">
            <button className="soft" disabled={!ready} onClick={log}>
              Log now
            </button>
            <button className="primary" onClick={() => change(startNextSet(session, Date.now()))}>
              Start set {n}
            </button>
          </div>
        ) : (
          <button className="primary" disabled={!ready} onClick={log}>
            Log set {n}
            <small>{ready ? summary : 'Enter weight and reps'}</small>
          </button>
        )}
      </div>
    </>
  );
}

function LoggedSet({ n, set, prev, ex, onEdit }: { n: number; set: SetEntry; prev: SetEntry | undefined; ex: Exercise; onEdit: () => void }) {
  const c = prev ? compareSets(setStrength(prev, ex), setStrength(set, ex)) : null;
  return (
    <li className="done">
      <button onClick={onEdit} aria-label={`Edit set ${n}: ${setText(set, ex)}${c ? `, ${changeText(c)}` : ''}`}>
        <span className="n">{n}</span>
        <b>{setText(set, ex)}</b>
        {c && <span className={c.delta > 0 ? 'change up' : 'change'}>{changeText(c)}</span>}
      </button>
    </li>
  );
}

function RestReadout({ session, onUndo }: { session: Session; onUndo: () => void }) {
  const now = useNow();
  const { rest } = session;
  if (!rest) return <p className="rest idle">Rest starts when you log a set.</p>;
  if (rest.endedAt !== null) return <p className="rest idle">Rested {clock(rest.endedAt - rest.since)}</p>;
  return (
    <div className="rest" role="timer" aria-label="Rest time">
      <span>Resting</span>
      {lastLogged(session) && (
        <button className="quiet" onClick={onUndo}>
          Undo set
        </button>
      )}
      <b>{clock(now - rest.since)}</b>
    </div>
  );
}

function ListSheet({ session, byId, change, onAdd, onClose, undo }: { session: Session; byId: Map<string, Exercise>; change: (s: Session) => void; onAdd: () => void; onClose: () => void; undo: (text: string) => void }) {
  const toast = useToast();
  const [naming, setNaming] = useState<string | null>(null);
  const currentId = session.exercises[session.position]?.id;
  const apply = (exercises: Session['exercises']) =>
    change({ ...session, exercises, position: Math.max(0, exercises.findIndex((e) => e.id === currentId)) });
  const plan = session.exercises.map((e) => ({ exerciseId: e.exerciseId, sets: e.plannedSets }));
  const saveAs = async () => {
    if (session.type === 'custom') await db.templates.add(customTemplate(naming!.trim(), plan));
    else await db.templates.put({ id: session.type, name: session.type === 'upper' ? 'Upper' : 'Lower', type: session.type, exercises: plan });
    onClose();
    toast.show(session.type === 'custom' ? `Saved ${naming!.trim()}.` : `This is now your ${session.type} day.`);
  };
  return (
    <Sheet title="Today's exercises" onClose={onClose}>
      <ListEditor
        items={session.exercises.map((e) => ({ key: e.id, name: byId.get(e.exerciseId)?.name ?? '', sets: e.plannedSets, done: e.sets.length }))}
        onMove={(a, b) => apply(move(session.exercises, a, b))}
        onSets={(i, sets) => apply(session.exercises.map((e, j) => (j === i ? { ...e, plannedSets: sets } : e)))}
        onRemove={(i) => {
          apply(session.exercises.filter((_, j) => j !== i));
          undo('Exercise removed.');
        }}
        onAdd={onAdd}
      />
      {session.exercises.length > 0 &&
        (session.type !== 'custom' ? (
          <button className="quiet wide" onClick={() => void saveAs()}>
            Use this list every {session.type} day
          </button>
        ) : naming === null ? (
          <button className="quiet wide" onClick={() => setNaming('')}>
            Save this list to reuse
          </button>
        ) : (
          <div className="row">
            <input className="text-input" autoFocus placeholder="Name, such as Push" aria-label="Name for this list" value={naming} onChange={(e) => setNaming(e.target.value)} />
            <button className="primary" disabled={!naming.trim()} onClick={() => void saveAs()}>
              Save
            </button>
          </div>
        ))}
    </Sheet>
  );
}
