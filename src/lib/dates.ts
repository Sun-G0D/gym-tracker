const pad = (n: number) => String(n).padStart(2, '0');

/** The phone's own calendar date, not UTC. */
export function localDate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function isDate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = parse(s);
  return !Number.isNaN(d.getTime()) && localDate(d) === s;
}

/** Noon avoids daylight-saving edges when adding days. */
const parse = (s: string) => new Date(`${s}T12:00:00`);

export function addDays(date: string, days: number): string {
  const d = parse(date);
  d.setDate(d.getDate() + days);
  return localDate(d);
}

/** Monday of the week containing the date. */
export function weekStart(date: string): string {
  return addDays(date, -((parse(date).getDay() + 6) % 7));
}

export function formatDate(date: string, withYear = false): string {
  return parse(date).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    ...(withYear ? { year: 'numeric' } : { weekday: 'short' }),
  });
}

export function shortDate(date: string): string {
  return parse(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function clock(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`;
}
