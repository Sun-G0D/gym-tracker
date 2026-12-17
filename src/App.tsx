import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { db, requestPersistence } from './lib/db';
import { recover } from './lib/live';
import { History } from './screens/History';
import { Home } from './screens/Home';
import { ImportScreen } from './screens/Import';
import { More } from './screens/More';
import { ExerciseProgress, Progress } from './screens/Progress';
import { SessionDetail } from './screens/SessionDetail';
import { Workout } from './screens/Workout';
import { useToast } from './ui/Toast';

export type Route =
  | { name: 'home' | 'progress' | 'history' | 'more' | 'import' }
  | { name: 'workout' | 'session' | 'exercise'; id: string };

export type Go = (r: Route) => void;

const TABS = [
  ['home', 'Workout', 'M2 10v4M5 7v10M19 7v10M22 10v4M5 12h14'],
  ['progress', 'Progress', 'M4 19 10 12l4 3 6-9'],
  ['history', 'History', 'M4 6h16M4 12h16M4 18h10'],
  ['more', 'More', 'M5 12h.01M12 12h.01M19 12h.01'],
] as const;

const PARENT: Partial<Record<Route['name'], Route['name']>> = { exercise: 'progress', session: 'history', import: 'more' };

/** Past this, opening the app offers Resume instead of jumping straight back in. */
const RESUME_WITHIN = 4 * 60 * 60 * 1000;

export function App() {
  const toast = useToast();
  const [route, setRoute] = useState<Route | null>(null);
  const [recovered, setRecovered] = useState(false);
  const active = useLiveQuery(() => db.sessions.where('status').equals('active').first().then((s) => s ?? null));
  const { needRefresh, updateServiceWorker } = useRegisterSW();

  useEffect(() => {
    void requestPersistence();
    void recover(db).finally(() => setRecovered(true));
  }, []);

  // Reopen exactly where the workout was if iOS closed the app.
  useEffect(() => {
    if (route || !recovered || active === undefined) return;
    const last = active && Math.max(active.rest?.since ?? 0, Date.parse(active.startedAt ?? '') || 0);
    setRoute(active && last && Date.now() - last < RESUME_WITHIN ? { name: 'workout', id: active.id } : { name: 'home' });
  }, [route, active, recovered]);

  const go: Go = (r) => {
    toast.clear();
    setRoute(r);
    window.scrollTo(0, 0);
  };

  if (!route) return null;
  if (route.name === 'workout') return <Workout key={route.id} id={route.id} go={go} />;

  const tab = PARENT[route.name] ?? route.name;
  return (
    <>
      <main className="page">
        {route.name === 'home' && <Home active={active ?? null} go={go} update={needRefresh[0] ? () => void updateServiceWorker(true) : null} />}
        {route.name === 'progress' && <Progress go={go} />}
        {route.name === 'exercise' && <ExerciseProgress id={route.id} go={go} />}
        {route.name === 'history' && <History go={go} />}
        {route.name === 'session' && <SessionDetail key={route.id} id={route.id} go={go} />}
        {route.name === 'import' && <ImportScreen go={go} />}
        {route.name === 'more' && <More go={go} />}
      </main>
      <nav className="tabs" aria-label="Main">
        {TABS.map(([name, label, path]) => (
          <button key={name} aria-current={tab === name ? 'page' : undefined} onClick={() => go({ name })}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d={path} />
            </svg>
            {label}
          </button>
        ))}
      </nav>
    </>
  );
}
