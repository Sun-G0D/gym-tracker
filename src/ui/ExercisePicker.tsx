import { useState } from 'react';
import { db } from '../lib/db';
import { equipmentName, makeExercise } from '../lib/library';
import type { Equipment, Exercise } from '../lib/types';
import { uid } from '../lib/workout';
import { Sheet } from './Sheet';

interface Props {
  title: string;
  exercises: Exercise[];
  group: 'upper' | 'lower' | 'any';
  /** Shown first when swapping. */
  suggest?: string | undefined;
  /** Already in the workout. */
  exclude?: string[];
  multiple?: { action: string; hint?: string };
  onPick: (ids: string[]) => void;
  onClose: () => void;
}

export function ExercisePicker({ title, exercises, group, suggest, exclude = [], multiple, onPick, onClose }: Props) {
  const [query, setQuery] = useState('');
  const [chosen, setChosen] = useState<string[]>([]);
  const [equipment, setEquipment] = useState<Equipment | null>(null);
  const q = query.trim().toLowerCase();
  const rank = (e: Exercise) => (e.id === suggest ? 0 : e.group === group || group === 'any' ? 1 : e.group === 'any' ? 2 : 3);
  const list = exercises
    .filter((e) => !exclude.includes(e.id) && e.name.toLowerCase().includes(q))
    .sort((a, b) => rank(a) - rank(b));
  const exact = exercises.some((e) => e.name.toLowerCase() === q);

  const pick = (id: string) => {
    if (!multiple) onPick([id]);
    else setChosen((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]));
  };
  const create = async (eq: Equipment) => {
    const bar = exercises.find((e) => e.equipment === 'smith')?.barWeight;
    const ex = { ...makeExercise(uid(), query.trim(), eq, group), ...(bar !== undefined && { barWeight: bar }) };
    await db.exercises.add(ex);
    setQuery('');
    setEquipment(null);
    if (multiple) setChosen((c) => [...c, ex.id]);
    else onPick([ex.id]);
  };

  return (
    <Sheet
      title={title}
      onClose={onClose}
      footer={
        multiple && (
          <button className="primary" disabled={!chosen.length} onClick={() => onPick(chosen)}>
            {chosen.length ? `${multiple.action} (${chosen.length})` : 'Choose exercises'}
          </button>
        )
      }
    >
      {multiple?.hint && <p className="hint">{multiple.hint}</p>}
      <input className="text-input" type="search" placeholder="Search or type a new name" aria-label="Search exercises" value={query} onChange={(e) => setQuery(e.target.value)} />
      <ul className="pick-list">
        {list.map((e) => {
          const at = chosen.indexOf(e.id);
          return (
            <li key={e.id}>
              <button aria-pressed={multiple ? at >= 0 : undefined} onClick={() => pick(e.id)}>
                <span>
                  {e.name}
                  <small>{equipmentName[e.equipment]}</small>
                </span>
                {multiple && <i className="tick">{at >= 0 ? at + 1 : ''}</i>}
              </button>
            </li>
          );
        })}
      </ul>
      {q && !exact && (
        <div className="create">
          <p>
            Add “{query.trim()}” as a new exercise. What does it use?
          </p>
          <div className="row wrap">
            {(Object.keys(equipmentName) as Equipment[]).map((eq) => (
              <button key={eq} className="soft" aria-pressed={equipment === eq} onClick={() => void create(eq)}>
                {equipmentName[eq]}
              </button>
            ))}
          </div>
        </div>
      )}
    </Sheet>
  );
}
