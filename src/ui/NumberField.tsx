import { useState } from 'react';
import { num } from '../lib/format';

interface Props {
  value: number | null;
  onChange: (n: number | null) => void;
  label: string;
  className?: string;
}

const parse = (s: string): number | null => {
  const t = s.trim().replace(',', '.');
  return /^\d*\.?\d*$/.test(t) && /\d/.test(t) ? Number(t) : null;
};

/** Decimal entry that keeps what is being typed ("20." on the way to "20.5"). */
export function NumberField({ value, onChange, label, className }: Props) {
  const [text, setText] = useState(value === null ? '' : num(value));
  const shown = parse(text) === value ? text : value === null ? '' : num(value);
  return (
    <input
      className={className}
      type="text"
      inputMode="decimal"
      autoComplete="off"
      enterKeyHint="done"
      aria-label={label}
      value={shown}
      onFocus={(e) => e.currentTarget.select()}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      onChange={(e) => {
        if (!/^\d*[.,]?\d*$/.test(e.target.value)) return;
        setText(e.target.value);
        onChange(parse(e.target.value));
      }}
    />
  );
}

export function Stepper({ value, onChange, label, step = 1, min = 0 }: Props & { step?: number; min?: number }) {
  const at = value ?? 0;
  return (
    <div className="stepper" role="group" aria-label={label}>
      <button aria-label={`Decrease ${label}`} disabled={at <= min} onClick={() => onChange(Math.max(min, Math.round((at - step) * 100) / 100))}>
        −
      </button>
      <NumberField value={value} onChange={onChange} label={label} />
      <button aria-label={`Increase ${label}`} onClick={() => onChange(Math.round((at + step) * 100) / 100)}>
        +
      </button>
    </div>
  );
}
