import { useState } from 'react';
import type { Go } from '../App';
import { estimateDates } from '../import/estimate';
import { formatDate } from '../lib/dates';
import { db } from '../lib/db';
import { sessionTitle } from '../lib/format';
import { chronological, totalSets } from '../lib/workout';
import { EstimateForm } from '../ui/EstimateForm';
import { useExercises, useSessions } from '../ui/hooks';
import { Sheet } from '../ui/Sheet';
import { useToast } from '../ui/Toast';

export function History({ go }: { go: Go }) {
  const sessions = useSessions();
  const { byId } = useExercises();
  const toast = useToast();
  const [dating, setDating] = useState(false);
  if (!sessions) return null;
  const list = chronological(sessions.filter((s) => s.status === 'done')).reverse();
  const undated = list.filter((s) => !s.date);
  const unsure = (s: (typeof list)[number]) => s.exercises.flatMap((e) => e.sets).filter((x) => x.uncertain).length;

  return (
    <>
      <h1>History</h1>
      {!list.length && <p className="hint">Finished workouts appear here. You can also import old notes under More.</p>}
      {undated.length > 0 && (
        <button className="notice as-button" onClick={() => setDating(true)}>
          {undated.length} {undated.length === 1 ? 'workout has' : 'workouts have'} no date, so weekly progress leaves them out. <b>Estimate dates</b>
        </button>
      )}
      <ul className="rows">
        {list.map((s) => (
          <li key={s.id}>
            <button onClick={() => go({ name: 'session', id: s.id })}>
              <span>
                <b>{sessionTitle(s)}</b>
                <small>{s.exercises.filter((e) => e.sets.length).map((e) => byId.get(e.exerciseId)?.name).slice(0, 2).join(', ')}</small>
              </span>
              <span className="end">
                {s.date ? `${s.dateEstimated ? 'About ' : ''}${formatDate(s.date)}` : 'No date'}
                <small>
                  {totalSets(s)} sets{unsure(s) > 0 && `, ${unsure(s)} to check`}
                </small>
              </span>
            </button>
          </li>
        ))}
      </ul>
      {dating && (
        <Sheet title="Estimate dates" onClose={() => setDating(false)}>
          <EstimateForm
            count={undated.length}
            onApply={async (last, spacing) => {
              const before = undated;
              await db.sessions.bulkPut(estimateDates(undated, last, spacing));
              setDating(false);
              toast.show('Dates estimated.', () => void db.sessions.bulkPut(before));
            }}
          />
        </Sheet>
      )}
    </>
  );
}
