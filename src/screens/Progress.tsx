import { useState } from 'react';
import type { Go } from '../App';
import { compareSets, RELIABLE_REPS } from '../lib/calc';
import { formatDate, shortDate } from '../lib/dates';
import { changeText, num } from '../lib/format';
import { best, exercisePoints, strengthIndex, weeklyPoints, type Point } from '../lib/progress';
import { useExercises, useSessions } from '../ui/hooks';
import { LineChart, type Series } from '../ui/LineChart';

/** Checked for color blindness and contrast on the chart surface. */
const COLORS = ['#3987e5', '#d95926', '#199e70', '#c98500'];

const pointLabel = (p: Point, short = true) => (p.date ? (short ? shortDate(p.date) : `${p.estimated ? 'About ' : ''}${formatDate(p.date)}`) : p.label || 'No date');

export function Progress({ go }: { go: Go }) {
  const sessions = useSessions();
  const { list } = useExercises();
  if (!sessions || !list) return null;
  const index = strengthIndex(sessions, list);
  const rows = list
    .map((ex) => ({ ex, points: exercisePoints(sessions, ex) }))
    .filter((r) => r.points.length)
    .sort((a, b) => b.points.length - a.points.length);
  const unsure = sessions.some((s) => s.exercises.some((e) => e.sets.some((x) => x.uncertain)));
  const undated = sessions.some((s) => s.status === 'done' && !s.date);

  return (
    <>
      <h1>Progress</h1>
      {!rows.length && <p className="hint">Log a workout or import old notes, and each set’s progress appears here.</p>}
      {rows.length > 0 && (
        <section className="panel">
          <h2>Overall strength</h2>
          {index.length > 0 ? (
            <>
              <LineChart title="Overall strength by week" unit="" labels={index.map((w) => shortDate(w.week))} series={[{ name: 'Strength', color: COLORS[0]!, values: index.map((w) => w.index) }]} />
              <p className="hint">100 is the average of your first two workouts on each exercise, so 110 means about 10% stronger.{unsure && ' Sets marked Check are left out until you confirm them in History.'}</p>
            </>
          ) : undated ? (
            <button className="notice as-button" onClick={() => go({ name: 'history' })}>
              This goes week by week, so it needs dates. <b>Estimate dates in History</b>
            </button>
          ) : (
            <p className="hint">Appears once an exercise has three workouts.</p>
          )}
        </section>
      )}
      <ul className="rows">
        {rows.map(({ ex, points }) => {
          const cur = points.at(-1)!;
          const prev = points.at(-2);
          const top = best(cur);
          const c = compareSets(prev?.sets[0] ?? null, cur.sets[0] ?? null);
          return (
            <li key={ex.id}>
              <button onClick={() => go({ name: 'exercise', id: ex.id })}>
                <span>
                  <b>{ex.name}</b>
                  <small>{c ? `Set 1: ${changeText(c).toLowerCase()} on the time before` : `${points.length} ${points.length === 1 ? 'workout' : 'workouts'}`}</small>
                </span>
                <span className="end">
                  <b className="stat">{top === null ? '?' : Math.round(top)}</b>
                  <small>lb est. max</small>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </>
  );
}

export function ExerciseProgress({ id, go }: { id: string; go: Go }) {
  const sessions = useSessions();
  const { byId } = useExercises();
  const [weekly, setWeekly] = useState(false);
  const ex = byId.get(id);
  if (!sessions || !ex) return null;
  const all = exercisePoints(sessions, ex);
  const points = weekly ? weeklyPoints(all) : all;
  const count = Math.max(0, ...points.map((p) => p.sets.length));
  const charted = Math.min(count, COLORS.length);
  const series: Series[] = Array.from({ length: charted }, (_, i) => ({
    name: `Set ${i + 1}`,
    color: COLORS[i]!,
    values: points.map((p) => p.sets[i]?.e1rm ?? null),
    faint: points.map((p) => p.sets[i]?.reliable === false),
  }));
  const left = all.length - all.filter((p) => p.date).length;

  return (
    <>
      <button className="quiet back" onClick={() => go({ name: 'progress' })}>
        All exercises
      </button>
      <h1>{ex.name}</h1>
      <div className="segmented" role="group" aria-label="Chart by">
        <button aria-pressed={!weekly} onClick={() => setWeekly(false)}>
          Each workout
        </button>
        <button aria-pressed={weekly} onClick={() => setWeekly(true)}>
          Best of each week
        </button>
      </div>
      {weekly && left > 0 && (
        <button className="notice as-button" onClick={() => go({ name: 'history' })}>
          {left} {left === 1 ? 'workout is' : 'workouts are'} left out because they have no date. <b>Estimate dates in History</b>
        </button>
      )}
      {points.length > 0 && (
        <section className="panel">
          <h2>Estimated one-rep max, lb</h2>
          <LineChart key={String(weekly)} title={`Estimated one-rep max for ${ex.name} by set`} unit="" labels={points.map((p) => pointLabel(p))} series={series} />
          <p className="hint">
            Worked out from weight and reps, so different weights can be compared.
            {series.some((s) => s.faint?.some(Boolean)) && ` Hollow points are sets over ${RELIABLE_REPS} reps, where the estimate is rougher.`}
          </p>
        </section>
      )}
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th scope="col">{weekly ? 'Week of' : 'Workout'}</th>
              {Array.from({ length: count }, (_, i) => (
                <th scope="col" key={i}>
                  Set {i + 1}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {points
              .map((p, i) => ({ p, prev: points[i - 1] }))
              .reverse()
              .map(({ p, prev }) => (
                <tr key={p.key}>
                  <th scope="row">{pointLabel(p)}</th>
                  {Array.from({ length: count }, (_, i) => {
                    const s = p.sets[i] ?? null;
                    const c = compareSets(prev?.sets[i] ?? null, s);
                    return (
                      <td key={i}>
                        {s ? `${num(s.weight)} × ${num(s.reps)}` : ''}
                        {c && <small className={c.delta > 0 ? 'up' : ''}>{changeText(c).replace(' est. max', '')}</small>}
                      </td>
                    );
                  })}
                </tr>
              ))}
          </tbody>
        </table>
      </div>
      <p className="hint">The small number is the change from the {weekly ? 'week' : 'workout'} before. Pounds are estimated max.</p>
    </>
  );
}
