import { useState } from 'react';
import type { Go } from '../App';
import { estimateDates } from '../import/estimate';
import { matchNames, parseFile, type FileSession, type GymFile } from '../import/format';
import { aiInstructions } from '../import/instructions';
import { restoreBackup, saveImport } from '../import/store';
import { formatDate } from '../lib/dates';
import { db } from '../lib/db';
import { clearMirror } from '../lib/live';
import { equipmentName, makeExercise } from '../lib/library';
import { setText } from '../lib/format';
import type { SetEntry } from '../lib/types';
import { EstimateForm } from '../ui/EstimateForm';
import { useExercises, useSessions } from '../ui/hooks';
import { SetSheet } from '../ui/SetSheet';
import { Sheet } from '../ui/Sheet';
import { useToast } from '../ui/Toast';

export function ImportScreen({ go }: { go: Go }) {
  const { list: exercises } = useExercises();
  const toast = useToast();
  const [text, setText_] = useState('');
  const [errors, setErrors] = useState<string[]>([]);
  const [file, setFile] = useState<GymFile | null>(null);
  const [manual, setManual] = useState<string | null>(null);
  if (!exercises) return null;

  const read = (input: string) => {
    const r = parseFile(input);
    if (r.ok) {
      setErrors([]);
      setFile(r.file);
      window.scrollTo(0, 0);
    } else setErrors(r.errors);
  };
  const copy = async () => {
    const body = aiInstructions(exercises);
    try {
      await navigator.clipboard.writeText(body);
      toast.show('Copied. Paste it into your AI chat, then add your notes below it.');
    } catch {
      setManual(body);
    }
  };

  if (file?.backup) return <Restore file={file} onCancel={() => setFile(null)} go={go} />;
  if (file) return <Review file={file} onCancel={() => setFile(null)} go={go} />;

  return (
    <>
      <button className="quiet back" onClick={() => go({ name: 'more' })}>
        More
      </button>
      <h1>Import workouts</h1>
      <section className="step">
        <h2>From notes</h2>
        <p>An AI chat can turn your notes into a file this app reads. Copy the instructions, paste them into the chat, and add your notes at the end.</p>
        <button className="soft wide" onClick={() => void copy()}>
          Copy instructions for AI
        </button>
      </section>
      <section className="step">
        <h2>Bring in the result</h2>
        <textarea
          className="text-input"
          rows={5}
          placeholder="Paste the AI’s reply here"
          aria-label="Paste the AI’s reply"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          value={text}
          onChange={(e) => setText_(e.target.value)}
        />
        {errors.length > 0 && (
          <div className="errors" role="alert">
            <b>Nothing was imported.</b>
            <ul>
              {errors.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          </div>
        )}
        <button className="primary wide" disabled={!text.trim()} onClick={() => read(text)}>
          Check it
        </button>
        <label className="soft wide file">
          Choose a file instead
          <input
            type="file"
            accept=".json,.txt,application/json,text/plain"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) read(await f.text());
            }}
          />
        </label>
      </section>
      {manual && (
        <Sheet title="Instructions for AI" onClose={() => setManual(null)}>
          <p className="hint">Copying was blocked. Select all of this and copy it.</p>
          <textarea className="text-input" rows={14} readOnly value={manual} onFocus={(e) => e.currentTarget.select()} />
        </Sheet>
      )}
    </>
  );
}

function Review({ file, onCancel, go }: { file: GymFile; onCancel: () => void; go: Go }) {
  const { list: exercises } = useExercises();
  const existing = useSessions();
  const toast = useToast();
  const [original] = useState(file.sessions);
  const [sessions, setSessions] = useState<FileSession[]>(file.sessions);
  const [choices, setChoices] = useState<Record<string, string>>({});
  const [duplicate, setDuplicate] = useState<'skip' | 'replace'>('skip');
  const [editing, setEditing] = useState<{ s: number; e: number; i: number } | null>(null);
  const [busy, setBusy] = useState(false);
  if (!exercises || !existing) return null;

  const ids = new Set(existing.map((s) => s.id));
  const repeats = sessions.filter((s) => ids.has(s.id)).length;
  const { fresh } = matchNames(sessions, exercises);
  const sets = sessions.flatMap((s) => s.exercises.flatMap((e) => e.sets));
  const undated = original.filter((s) => !s.date).length;
  const dated = sessions.filter((s) => s.dateEstimated && s.date).sort((a, b) => (a.date! < b.date! ? -1 : 1));
  const unsure = sessions.flatMap((s, si) =>
    s.exercises.flatMap((e, ei) => e.sets.flatMap((set, i) => (set.uncertain ? [{ s: si, e: ei, i, set, session: s, ex: e }] : []))),
  );
  const barFor = (name: string) => exercises.find((x) => x.name === name);
  const target = editing && sessions[editing.s]?.exercises[editing.e];
  const willSave = duplicate === 'skip' ? sessions.length - repeats : sessions.length;

  const putSet = (at: { s: number; e: number; i: number }, set: SetEntry) =>
    setSessions((all) =>
      all.map((s, si) =>
        si !== at.s ? s : { ...s, exercises: s.exercises.map((e, ei) => (ei !== at.e ? e : { ...e, sets: e.sets.map((x, i) => (i === at.i ? set : x)) })) },
      ),
    );

  return (
    <>
      <button className="quiet back" onClick={onCancel}>
        Cancel
      </button>
      <h1>Check before saving</h1>
      <p className="lead">
        <b>{sessions.length}</b> {sessions.length === 1 ? 'workout' : 'workouts'}, <b>{sets.length}</b> sets.
      </p>

      {repeats > 0 && (
        <section className="step">
          <h2>
            {repeats} already in the app
          </h2>
          <div className="segmented" role="group" aria-label="Workouts already in the app">
            <button aria-pressed={duplicate === 'skip'} onClick={() => setDuplicate('skip')}>
              Keep mine
            </button>
            <button aria-pressed={duplicate === 'replace'} onClick={() => setDuplicate('replace')}>
              Replace
            </button>
          </div>
        </section>
      )}

      {fresh.length > 0 && (
        <section className="step">
          <h2>New exercise names</h2>
          <p>If one is already in the app under another name, match it so its history stays together.</p>
          {fresh.map((f) => (
            <label key={f.key} className="match">
              {f.name}
              <div className="select">
                <select value={choices[f.key] ?? ''} onChange={(e) => setChoices({ ...choices, [f.key]: e.target.value })}>
                  <option value="">Add as new ({equipmentName[f.equipment].toLowerCase()})</option>
                  {f.options.map((o) => (
                    <option key={o.id} value={o.id}>
                      Same as {o.name}
                    </option>
                  ))}
                </select>
              </div>
            </label>
          ))}
        </section>
      )}

      {undated > 0 && (
        <section className="step">
          <h2>Dates</h2>
          {dated.length > 0 ? (
            <>
              <p>
                Estimated from {formatDate(dated[0]!.date!, true)} to {formatDate(dated.at(-1)!.date!, true)}.
              </p>
              <button className="quiet" onClick={() => setSessions(sessions.map((s, i) => ({ ...s, date: original[i]!.date, dateEstimated: original[i]!.dateEstimated })))}>
                Remove estimated dates
              </button>
            </>
          ) : (
            <>
              <p>{undated} workouts have no date. Estimate them to see weekly progress, or leave them in order without dates.</p>
              <EstimateForm count={undated} onApply={(last, days) => setSessions(estimateDates(sessions, last, days))} />
            </>
          )}
        </section>
      )}

      {unsure.length > 0 && (
        <section className="step">
          <h2>{unsure.length} sets to check</h2>
          <p>Tap one to fix it. You can also leave these and correct them later in History.</p>
          <ul className="rows tight">
            {unsure.map((u) => (
              <li key={u.set.id}>
                <button onClick={() => setEditing({ s: u.s, e: u.e, i: u.i })}>
                  <span>
                    <b>
                      {u.session.label ?? 'Workout'}, {u.ex.name}: {u.set.raw}
                    </b>
                    <small>{u.set.uncertain}</small>
                  </span>
                  <span className="end">{setText(u.set, barFor(u.ex.name) ?? makeExercise('', u.ex.name, u.ex.equipment))}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="sticky-action">
        <button
          className="primary wide"
          disabled={busy || !willSave}
          onClick={async () => {
            setBusy(true);
            try {
              const r = await saveImport(db, sessions, choices, duplicate);
              go({ name: 'history' });
              const n = r.added + r.replaced;
              toast.show(`Saved ${n} ${n === 1 ? 'workout' : 'workouts'}${r.skipped ? `, kept ${r.skipped} as they were` : ''}.`);
            } catch {
              setBusy(false);
              toast.show('Nothing was saved. Check that your phone has free space, then try again.');
            }
          }}
        >
          {willSave ? `Save ${willSave} ${willSave === 1 ? 'workout' : 'workouts'}` : 'Nothing new to save'}
        </button>
      </div>

      {editing && target?.sets[editing.i] && (
        <SetSheet
          ex={barFor(target.name) ?? makeExercise('', target.name, target.equipment)}
          set={target.sets[editing.i]!}
          title={`${sessions[editing.s]!.label ?? 'Workout'}, set ${editing.i + 1}`}
          recent={[]}
          onClose={() => setEditing(null)}
          onSave={(set) => {
            putSet(editing, set);
            setEditing(null);
          }}
        />
      )}
    </>
  );
}

function Restore({ file, onCancel, go }: { file: GymFile; onCancel: () => void; go: Go }) {
  const existing = useSessions();
  const toast = useToast();
  const when = file.backup!.exportedAt.slice(0, 10);
  if (!existing) return null;
  return (
    <>
      <button className="quiet back" onClick={onCancel}>
        Cancel
      </button>
      <h1>Restore backup?</h1>
      <p className="lead">
        This backup has <b>{file.sessions.length}</b> workouts, saved {formatDate(when, true)}.
      </p>
      <p>
        {existing.length
          ? `It replaces everything on this phone, including the ${existing.length} workouts here now. This cannot be undone.`
          : 'There is nothing on this phone yet, so nothing will be lost.'}
      </p>
      <div className="sticky-action">
        <button
          className="primary wide"
          onClick={async () => {
            try {
              await restoreBackup(db, file);
              clearMirror();
              go({ name: 'history' });
              toast.show(`Restored ${file.sessions.length} workouts.`);
            } catch {
              toast.show('The backup was not restored. Your current workouts are unchanged.');
            }
          }}
        >
          {existing.length ? 'Replace and restore' : 'Restore'}
        </button>
      </div>
    </>
  );
}
