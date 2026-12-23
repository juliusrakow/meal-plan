import { createContext, useContext, useEffect, useState, useSyncExternalStore } from 'react';
import type { World } from '../shared/planning.ts';
import { today, weekStart } from '../shared/dates.ts';
import type { Store } from './store.ts';

export interface Session { store: Store; me: string; signOut: () => Promise<void> }
export const SessionContext = createContext<Session>(null!);

export function useData() {
  const session = useContext(SessionContext);
  const { store } = session;
  useSyncExternalStore(store.subscribe, store.snapshot);
  const world: World = {
    people: store.list('person').sort((a, b) => a.name.localeCompare(b.name)),
    recipes: store.list('recipe').sort((a, b) => a.title.localeCompare(b.title)),
    meals: store.list('meal'),
    activities: store.list('activity'),
    tasks: store.list('task').sort((a, b) => a.title.localeCompare(b.title)),
    placements: store.list('placement'),
    blocks: store.list('block'),
  };
  const weekStartDay = store.get('settings', 'settings')?.weekStartDay ?? 6;
  return { ...session, world, weekStartDay };
}

/** The week being planned, remembered while the app is open. Defaults to the week we are in. */
let chosen: string | null = null;
export function useWeek(startDay: number) {
  const [, redraw] = useState(0);
  const current = weekStart(today(), startDay);
  const start = weekStart(chosen ?? current, startDay);
  return { start, current, setStart: (d: string) => { chosen = d; redraw((n) => n + 1); } };
}

export const go = (path: string) => { location.hash = path; };

export function useRoute() {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const on = () => { setHash(location.hash); window.scrollTo(0, 0); };
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  return hash.replace(/^#\/?/, '').split('/');
}

export const newId = (type: string) => `${type}:${crypto.randomUUID()}`;
export const PERSON_COLORS = ['var(--person-1)', 'var(--person-2)'];
