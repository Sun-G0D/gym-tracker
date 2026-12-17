import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import type { Go } from '../App';
import { backupName, csvName, makeBackup, toCsv } from '../import/store';
import { formatDate, localDate } from '../lib/dates';
import { db } from '../lib/db';
import { num } from '../lib/format';
import { equipmentName } from '../lib/library';
import type { Exercise, Template } from '../lib/types';
import { ExercisePicker } from '../ui/ExercisePicker';
import { isInstalled, useExercises, useSessions } from '../ui/hooks';
import { ListEditor, move } from '../ui/ListEditor';
import { Stepper } from '../ui/NumberField';
import { Sheet } from '../ui/Sheet';
import { useToast } from '../ui/Toast';

/** Share sheet on the phone, download elsewhere. False means the user backed out. */
async function deliver(name: string, body: string, type: string): Promise<boolean> {
  const file = new File([body], name, { type });
  if (isInstalled() && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return true;
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return false;
      // Sharing was blocked, so fall through to a download.
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return true;
}

export function More({ go }: { go: Go }) {
  const settings = useLiveQuery(() => db.settings.get('settings'));
  const templates = useLiveQuery(() => db.templates.toArray());
  const sessions = useSessions();
  const { list: exercises, byId } = useExercises();
  const toast = useToast();
  const [exercise, setExercise] = useState<Exercise | null>(null);
  const [template, setTemplate] = useState<Template | null>(null);
  if (!settings || !templates || !sessions || !exercises) return null;

  const backup = async () => {
    const now = new Date();
    const data = await makeBackup(db, now);
    // The copy records itself, so restoring it does not ask for a backup straight away.
    data.backup!.settings = { ...data.backup!.settings, lastBackupAt: now.toISOString() };
    if (await deliver(backupName(now), JSON.stringify(data), 'application/json')) {
      await db.settings.update('settings', { lastBackupAt: now.toISOString() });
      toast.show('Backup saved. Keep it somewhere off this phone, such as iCloud Drive.');
    }
  };
  const order = (t: Template) => (t.id === 'upper' ? 0 : t.id === 'lower' ? 1 : 2);
  const lists = [...templates].sort((a, b) => order(a) - order(b));
  const used = new Set(sessions.flatMap((s) => s.exercises.map((e) => e.exerciseId)));
  const planned = new Set(templates.flatMap((t) => t.exercises.map((e) => e.exerciseId)));
  const shown = exercises.filter((e) => used.has(e.id) || planned.has(e.id) || e.equipment === 'smith');

  return (
    <>
      <h1>More</h1>
      <section className="step">
        <h2>Backup</h2>
        <p>
          {settings.lastBackupAt ? `Last backup ${formatDate(localDate(new Date(settings.lastBackupAt)), true)}.` : 'No backup yet.'} Workouts are stored only on this phone.
        </p>
        <button className="primary wide" onClick={() => void backup()}>
          Save a backup
        </button>
        <div className="row">
          <button className="soft" onClick={() => go({ name: 'import' })}>
            Import or restore
          </button>
          <button className="soft" disabled={!sessions.length} onClick={() => void deliver(csvName(new Date()), toCsv(sessions.filter((s) => s.status === 'done'), exercises), 'text/csv')}>
            Export CSV
          </button>
        </div>
      </section>

      <section className="step">
        <h2>Workout lists</h2>
        <ul className="rows tight">
          {lists.map((t) => (
            <li key={t.id}>
              <button onClick={() => setTemplate(t)}>
                <span>
                  <b>{t.name}</b>
                  <small>{t.exercises.length} exercises</small>
                </span>
                <span className="end">Edit</span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className="step">
        <h2>Exercises</h2>
        <p>Set the Smith bar weight here. Changing it updates past workouts too.</p>
        <ul className="rows tight">
          {shown.map((e) => (
            <li key={e.id}>
              <button onClick={() => setExercise(e)}>
                <span>
                  <b>{e.name}</b>
                  <small>{equipmentName[e.equipment]}</small>
                </span>
                <span className="end">{e.equipment === 'smith' ? `${num(e.barWeight)} lb bar` : 'Edit'}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      {exercise && <ExerciseSheet ex={exercise} onClose={() => setExercise(null)} />}
      {template && <TemplateSheet template={template} exercises={exercises} byId={byId} onClose={() => setTemplate(null)} />}
    </>
  );
}

function ExerciseSheet({ ex, onClose }: { ex: Exercise; onClose: () => void }) {
  const [draft, setDraft] = useState(ex);
  const [everySmith, setEverySmith] = useState(true);
  const smith = ex.equipment === 'smith';
  const save = async () => {
    await db.transaction('rw', db.exercises, async () => {
      await db.exercises.put({ ...draft, name: draft.name.trim() });
      if (smith && everySmith) await db.exercises.filter((e) => e.equipment === 'smith').modify({ barWeight: draft.barWeight });
    });
    onClose();
  };
  return (
    <Sheet
      title={ex.name}
      onClose={onClose}
      footer={
        <button className="primary" disabled={!draft.name.trim()} onClick={() => void save()}>
          Save
        </button>
      }
    >
      <label className="stack">
        Name
        <input className="text-input" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
      </label>
      {smith && (
        <>
          <div className="field">
            <span className="field-name">
              Bar weight <small>lb</small>
            </span>
            <Stepper label="Bar weight" step={5} value={draft.barWeight} onChange={(n) => setDraft({ ...draft, barWeight: n ?? 0 })} />
          </div>
          <p className="hint">Look for a “starting resistance” sticker on the machine’s frame. Use 0 to count plates only.</p>
          <button className="switch" role="switch" aria-checked={everySmith} onClick={() => setEverySmith(!everySmith)}>
            Use for every Smith exercise
            <i />
          </button>
        </>
      )}
      {ex.equipment === 'dumbbell' && (
        <div className="field">
          <span className="field-name">
            Dumbbells go up by <small>lb</small>
          </span>
          <Stepper label="Dumbbell step" step={2.5} min={2.5} value={draft.step} onChange={(n) => setDraft({ ...draft, step: n && n >= 1 ? n : 5 })} />
        </div>
      )}
    </Sheet>
  );
}

function TemplateSheet({ template, exercises, byId, onClose }: { template: Template; exercises: Exercise[]; byId: Map<string, Exercise>; onClose: () => void }) {
  const toast = useToast();
  const [draft, setDraft] = useState(template);
  const [adding, setAdding] = useState(false);
  const set = (list: Template['exercises']) => setDraft({ ...draft, exercises: list });
  const list = draft.exercises;
  return (
    <>
      <Sheet
        title={template.name}
        onClose={onClose}
        footer={
          <>
            {template.type === 'custom' && (
              <button
                className="soft"
                onClick={async () => {
                  await db.templates.delete(template.id);
                  onClose();
                  toast.show(`${template.name} deleted.`, () => void db.templates.put(template));
                }}
              >
                Delete list
              </button>
            )}
            <button
              className="primary"
              disabled={!list.length}
              onClick={async () => {
                await db.templates.put(draft);
                onClose();
              }}
            >
              Save
            </button>
          </>
        }
      >
        <ListEditor
          items={list.map((e) => ({ key: e.exerciseId, name: byId.get(e.exerciseId)?.name ?? '', sets: e.sets }))}
          onMove={(a, b) => set(move(list, a, b))}
          onSets={(i, sets) => set(list.map((e, j) => (j === i ? { ...e, sets } : e)))}
          onRemove={(i) => set(list.filter((_, j) => j !== i))}
          onAdd={() => setAdding(true)}
        />
      </Sheet>
      {adding && (
        <ExercisePicker
          title="Add exercise"
          exercises={exercises}
          group={template.type === 'custom' ? 'any' : template.type}
          exclude={list.map((e) => e.exerciseId)}
          multiple={{ action: 'Add' }}
          onClose={() => setAdding(false)}
          onPick={(ids) => {
            set([...list, ...ids.map((exerciseId) => ({ exerciseId, sets: 3 }))]);
            setAdding(false);
          }}
        />
      )}
    </>
  );
}
