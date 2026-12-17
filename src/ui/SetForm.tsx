import { useState } from 'react';
import { num } from '../lib/format';
import type { Draft, Exercise, Segment } from '../lib/types';
import { NumberField, Stepper } from './NumberField';
import { PlateBar } from './PlateBar';

interface FieldProps {
  ex: Exercise;
  seg: Segment;
  onChange: (s: Segment) => void;
  recent: number[];
}

function WeightField({ ex, seg, onChange, recent }: FieldProps) {
  if (ex.equipment === 'smith') return <PlateBar ex={ex} seg={seg} onChange={onChange} />;
  const weight = seg.weight ?? null;
  const set = (w: number | null) => {
    const { weight: _, ...rest } = seg;
    onChange(w === null ? rest : { ...rest, weight: w });
  };

  if (ex.equipment === 'dumbbell') {
    const step = ex.step || 5;
    const options = new Set(Array.from({ length: Math.ceil(150 / step) }, (_, i) => Math.round((i + 1) * step * 100) / 100));
    if (weight) options.add(weight);
    return (
      <div className="field">
        <span className="field-name">
          Weight <small>one dumbbell</small>
        </span>
        <div className="select">
          <select aria-label="Dumbbell weight" value={weight ?? ''} onChange={(e) => set(Number(e.target.value))}>
            {weight === null && <option value="">?</option>}
            {[...options]
              .sort((a, b) => a - b)
              .map((w) => (
                <option key={w} value={w}>
                  {num(w)} lb
                </option>
              ))}
          </select>
        </div>
      </div>
    );
  }

  const near = recent.filter((w) => w !== weight).sort((a, b) => Math.abs(a - (weight ?? 0)) - Math.abs(b - (weight ?? 0))).slice(0, 4).sort((a, b) => a - b);
  return (
    <>
      <div className="field">
        <span className="field-name">
          Weight <small>lb</small>
        </span>
        <NumberField className="weight-input" label="Weight in pounds" value={weight} onChange={set} />
      </div>
      {near.length > 0 && (
        <div className="recent" role="group" aria-label="Weights you have used">
          {near.map((w) => (
            <button key={w} onClick={() => set(w)}>
              {num(w)}
            </button>
          ))}
        </div>
      )}
    </>
  );
}

function RepsField({ seg, onChange, name = 'Reps' }: { seg: Segment; onChange: (s: Segment) => void; name?: string }) {
  return (
    <div className="field">
      <span className="field-name">{name}</span>
      <Stepper label={name} value={seg.reps} onChange={(reps) => onChange({ ...seg, reps })} />
    </div>
  );
}

function Failure({ seg, onChange }: { seg: Segment; onChange: (s: Segment) => void }) {
  return (
    <button className="switch" role="switch" aria-checked={seg.toFailure === true} onClick={() => onChange({ ...seg, toFailure: !seg.toFailure })}>
      To failure
      <i />
    </button>
  );
}

const hasDetails = (d: Draft) => d.segments.length > 1 || !!d.note || d.segments.some((s) => s.extraReps > 0);

/** Enters or edits one set. The common case is the weight, the reps and nothing else. */
export function SetForm({ ex, value, onChange, recent }: { ex: Exercise; value: Draft; onChange: (d: Draft) => void; recent: number[] }) {
  const [more, setMore] = useState(false);
  const open = more || hasDetails(value);
  const first = value.segments[0];
  if (!first) return null;
  const split = first.side !== 'both';
  const put = (i: number, s: Segment) => onChange({ ...value, segments: value.segments.map((x, j) => (j === i ? s : x)) });
  // Both arms use the same weight unless someone edits an import that says otherwise.
  const putWeight = (s: Segment) =>
    onChange({
      ...value,
      segments: value.segments.map((x, j) => {
        if (j === 0) return s;
        if (!split || x.side === 'both') return x;
        const { weight: _w, platesPerSide: _p, plateWeightTotal: _t, ...rest } = x;
        return {
          ...rest,
          ...(s.weight !== undefined && { weight: s.weight }),
          ...(s.platesPerSide && { platesPerSide: s.platesPerSide }),
        };
      }),
    });
  const sides = value.segments.filter((s) => s.side !== 'both').length;

  const setSplit = () => {
    const tail = value.segments.slice(split ? sides : 1);
    onChange({
      ...value,
      segments: split
        ? [{ ...first, side: 'both' }, ...tail]
        : [{ ...first, side: 'left' }, { ...first, side: 'right' }, ...tail],
    });
  };
  const addDrop = () => {
    const prev = value.segments.at(-1)!;
    const lighter: Segment = { ...prev, side: 'both', extraReps: 0, reps: Math.max(1, Math.round((prev.reps ?? 6) / 2)) };
    if (lighter.platesPerSide) lighter.platesPerSide = lighter.platesPerSide.slice(0, -1);
    else if (lighter.weight) lighter.weight = ex.equipment === 'dumbbell' ? Math.max(ex.step, lighter.weight - ex.step) : lighter.weight;
    onChange({ ...value, segments: [...value.segments, lighter] });
  };

  return (
    <div className="set-form">
      <WeightField ex={ex} seg={first} onChange={putWeight} recent={recent} />
      {value.segments.map((seg, i) =>
        i === 0 || seg.side !== 'both' ? (
          <RepsField key={i} name={seg.side === 'both' ? 'Reps' : seg.side === 'left' ? 'Left reps' : 'Right reps'} seg={seg} onChange={(s) => put(i, s)} />
        ) : null,
      )}
      <div className="toggles">
        <Failure seg={first} onChange={(s) => onChange({ ...value, segments: value.segments.map((x, i) => (i === 0 || x.side !== 'both' ? { ...x, toFailure: s.toFailure } : x)) })} />
        <button className="quiet" aria-expanded={open} disabled={hasDetails(value)} onClick={() => setMore(!more)}>
          {open ? 'Fewer details' : 'More details'}
        </button>
      </div>
      {open && (
        <div className="details">
          {value.segments.map((seg, i) =>
            i === 0 || seg.side !== 'both' ? (
              <div className="field" key={i}>
                <span className="field-name">
                  {seg.side === 'both' ? 'Extra reps' : seg.side === 'left' ? 'Left extra' : 'Right extra'} <small>partial or assisted</small>
                </span>
                <Stepper label={`Extra reps${seg.side === 'both' ? '' : ` ${seg.side}`}`} value={seg.extraReps} onChange={(n) => put(i, { ...seg, extraReps: n ?? 0 })} />
              </div>
            ) : null,
          )}
          {value.segments.map((seg, i) =>
            i > 0 && seg.side === 'both' ? (
              <fieldset className="drop" key={i}>
                <legend>Drop {i - (split ? sides - 1 : 0)}</legend>
                <WeightField ex={ex} seg={seg} onChange={(s) => put(i, s)} recent={recent} />
                <RepsField name="Drop reps" seg={seg} onChange={(s) => put(i, s)} />
                <button className="quiet" onClick={() => onChange({ ...value, segments: value.segments.filter((_, j) => j !== i) })}>
                  Remove drop
                </button>
              </fieldset>
            ) : null,
          )}
          <div className="row">
            <button className="soft" onClick={addDrop}>
              Add drop
            </button>
            <button className="soft" onClick={setSplit}>
              {split ? 'Both sides together' : 'Left and right'}
            </button>
          </div>
          <input
            className="text-input"
            placeholder="Note"
            aria-label="Set note"
            value={value.note ?? ''}
            onChange={(e) => onChange({ ...value, note: e.target.value || null })}
          />
        </div>
      )}
    </div>
  );
}

/** Ready to save: every part has a weight. Reps may be blank only when editing old sets. */
export const isComplete = (d: Draft, ex: Exercise, needReps = true) =>
  d.segments.every((s) => (ex.equipment === 'smith' || s.weight !== undefined) && (!needReps || s.reps !== null));
