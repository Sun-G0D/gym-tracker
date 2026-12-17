import { useState } from 'react';
import type { Exercise, SetEntry } from '../lib/types';
import { isComplete, SetForm } from './SetForm';
import { Sheet } from './Sheet';

interface Props {
  ex: Exercise;
  set: SetEntry;
  title: string;
  recent: number[];
  onSave: (s: SetEntry) => void;
  onDelete?: () => void;
  onClose: () => void;
}

export function SetSheet({ ex, set, title, recent, onSave, onDelete, onClose }: Props) {
  const [draft, setDraft] = useState({ segments: set.segments, note: set.note });
  return (
    <Sheet
      title={title}
      onClose={onClose}
      footer={
        <>
          {onDelete && (
            <button className="soft" onClick={onDelete}>
              Delete set
            </button>
          )}
          <button className="primary" disabled={!isComplete(draft, ex, false)} onClick={() => onSave({ ...set, ...draft, uncertain: null })}>
            Save set
          </button>
        </>
      }
    >
      {set.raw && (
        <p className="original">
          Your note: <b>{set.raw}</b>
          {set.uncertain && <span>{set.uncertain}</span>}
        </p>
      )}
      <SetForm ex={ex} value={draft} onChange={setDraft} recent={recent} />
    </Sheet>
  );
}
