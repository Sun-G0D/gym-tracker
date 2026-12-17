import { useState } from 'react';
import { isDate, localDate } from '../lib/dates';
import { Stepper } from './NumberField';

export function EstimateForm({ count, onApply }: { count: number; onApply: (last: string, spacing: number) => void }) {
  const [last, setLast] = useState(localDate(new Date()));
  const [spacing, setSpacing] = useState<number | null>(4);
  return (
    <div className="estimate">
      <label className="field">
        <span className="field-name">Last of these {count} workouts</span>
        <input className="text-input" type="date" value={last} max={localDate(new Date())} onChange={(e) => setLast(e.target.value)} />
      </label>
      <div className="field">
        <span className="field-name">
          Days between <small>same type of workout</small>
        </span>
        <Stepper label="Days between workouts" value={spacing} min={1} onChange={setSpacing} />
      </div>
      <button className="soft wide" disabled={!isDate(last) || !spacing} onClick={() => onApply(last, spacing!)}>
        Estimate dates
      </button>
      <p className="hint">Estimated dates are marked “About”. You can correct any workout later.</p>
    </div>
  );
}
