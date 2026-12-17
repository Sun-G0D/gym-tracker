import { useState } from 'react';
import { PLATES, platesFor, segmentWeight, sum } from '../lib/calc';
import { num } from '../lib/format';
import type { Exercise, Segment } from '../lib/types';

const plateClass = (p: number) => `plate p${String(p).replace('.', '-')}`;

/** One loaded side of the bar. Tap a disc to add it, tap a loaded plate to take it off. */
export function PlateBar({ ex, seg, onChange }: { ex: Exercise; seg: Segment; onChange: (s: Segment) => void }) {
  const [added, setAdded] = useState(false);
  const plates = seg.platesPerSide ?? platesFor((seg.plateWeightTotal ?? 0) / 2) ?? [];
  const perSide = sum(plates);
  const set = (next: number[]) => {
    const { plateWeightTotal: _, ...rest } = seg;
    // Heaviest goes on first, as you would load it.
    onChange({ ...rest, platesPerSide: next.sort((a, b) => b - a) });
  };
  const total = segmentWeight({ ...seg, platesPerSide: plates }, ex);

  return (
    <div className="loader">
      <div className="load-total">
        <output aria-label="Total weight">
          <span className="big">{num(total ?? 0)}</span> lb
        </output>
        <p>
          {num(perSide)} each side
          <br />
          {ex.barWeight ? `${num(ex.barWeight)} lb bar` : 'plates only'}
        </p>
      </div>
      <div className="sleeve" role="group" aria-label="Plates on one side">
        <span className="collar" />
        {plates.map((p, i) => (
          <button
            // Position keeps equal plates distinct; the newest plate animates in.
            key={`${p}-${plates.slice(0, i).filter((x) => x === p).length}`}
            className={`${plateClass(p)}${added ? ' slide' : ''}`}
            aria-label={`Remove ${p} lb plate`}
            onClick={() => set(plates.filter((_, j) => j !== i))}
          >
            {p}
          </button>
        ))}
        {!plates.length && <span className="sleeve-hint">Empty bar. Tap a plate to load it.</span>}
      </div>
      <div className="discs">
        {[...PLATES].reverse().map((p) => (
          <button
            key={p}
            className={`disc ${plateClass(p)}`}
            aria-label={`Add ${p} lb plate to each side`}
            onClick={() => {
              setAdded(true);
              set([...plates, p]);
            }}
          >
            {p}
          </button>
        ))}
      </div>
    </div>
  );
}
