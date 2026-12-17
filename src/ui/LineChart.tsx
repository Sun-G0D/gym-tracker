import { useEffect, useRef, useState } from 'react';

export interface Series {
  name: string;
  color: string;
  values: (number | null)[];
  /** Drawn hollow: the estimate is less reliable. */
  faint?: boolean[];
}

interface Props {
  labels: string[];
  series: Series[];
  unit: string;
  title: string;
}

const H = 220;
const PAD = { top: 14, right: 14, bottom: 26, left: 40 };

function ticks(min: number, max: number): number[] {
  const span = max - min || 1;
  const raw = span / 3;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  const out: number[] = [];
  for (let t = Math.floor(min / step) * step; t <= max + step * 0.999; t += step) out.push(Math.round(t * 1000) / 1000);
  return out;
}

export function LineChart({ labels, series, unit, title }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(340);
  const [at, setAt] = useState<number | null>(null);
  useEffect(() => {
    const ro = new ResizeObserver(([e]) => e && setWidth(e.contentRect.width));
    if (box.current) ro.observe(box.current);
    return () => ro.disconnect();
  }, []);

  const all = series.flatMap((s) => s.values).filter((v): v is number => v !== null);
  if (!all.length) return null;
  const t = ticks(Math.min(...all), Math.max(...all));
  const lo = t[0]!;
  const hi = t.at(-1)!;
  const n = labels.length;
  const x = (i: number) => PAD.left + (n === 1 ? 0.5 : i / (n - 1)) * (width - PAD.left - PAD.right);
  const y = (v: number) => PAD.top + (1 - (v - lo) / (hi - lo || 1)) * (H - PAD.top - PAD.bottom);
  const shown = at ?? n - 1;
  const every = Math.ceil(n / 5);

  // Break the line where a value is missing rather than drawing through it.
  const path = (vals: (number | null)[]) => {
    let pen = false;
    return vals
      .map((v, i) => {
        if (v === null) {
          pen = false;
          return '';
        }
        const cmd = `${pen ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`;
        pen = true;
        return cmd;
      })
      .join('');
  };
  const point = (clientX: number) => {
    const left = box.current?.getBoundingClientRect().left ?? 0;
    const f = (clientX - left - PAD.left) / (width - PAD.left - PAD.right);
    setAt(Math.max(0, Math.min(n - 1, Math.round(f * (n - 1)))));
  };

  return (
    <figure className="chart">
      <div className="readout" aria-live="polite">
        <b>{labels[shown]}</b>
        {series.map((s) => (
          <span key={s.name}>
            {series.length > 1 && <i style={{ background: s.color }} />}
            {series.length > 1 && s.name} <b>{s.values[shown] == null ? 'none' : `${Math.round(s.values[shown]! * 10) / 10}${unit}`}</b>
          </span>
        ))}
      </div>
      <div
        ref={box}
        className="plot"
        tabIndex={0}
        role="img"
        aria-label={`${title}. Use left and right arrow keys to read values.`}
        onPointerDown={(e) => point(e.clientX)}
        onPointerMove={(e) => (e.pointerType === 'mouse' || e.buttons > 0) && point(e.clientX)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowLeft') setAt(Math.max(0, shown - 1));
          if (e.key === 'ArrowRight') setAt(Math.min(n - 1, shown + 1));
        }}
      >
        <svg width={width} height={H} aria-hidden="true">
          {t.map((v) => (
            <g key={v}>
              <line className="grid" x1={PAD.left} x2={width - PAD.right} y1={y(v)} y2={y(v)} />
              <text x={PAD.left - 8} y={y(v) + 4} textAnchor="end">
                {v}
              </text>
            </g>
          ))}
          {labels.map((l, i) =>
            (n - 1 - i) % every === 0 ? (
              <text key={i} x={x(i)} y={H - 6} textAnchor={n > 1 && i === n - 1 ? 'end' : 'middle'}>
                {l}
              </text>
            ) : null,
          )}
          <line className="cross" x1={x(shown)} x2={x(shown)} y1={PAD.top} y2={H - PAD.bottom} />
          {series.map((s) => (
            <g key={s.name} style={{ color: s.color }}>
              <path className="line" d={path(s.values)} />
              {s.values.map((v, i) =>
                v === null ? null : <circle key={i} className={s.faint?.[i] ? 'dot hollow' : 'dot'} cx={x(i)} cy={y(v)} r={i === shown ? 5.5 : 4} />,
              )}
            </g>
          ))}
        </svg>
      </div>
    </figure>
  );
}
