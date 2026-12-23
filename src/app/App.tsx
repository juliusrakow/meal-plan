import { useEffect, useState, type FormEvent } from 'react';
import { go, SessionContext, useData, useRoute, type Session } from './context.ts';
import { CONFIGURED, DEMO, demoRemote, supabase, supabaseRemote } from './remote.ts';
import { seedDemo } from './demo.ts';
import { localStorageFor, Store } from './store.ts';
import { Week } from './views/Week.tsx';
import { Day } from './views/Day.tsx';
import { Recipes, RecipeView, RecipeEdit } from './views/Recipes.tsx';
import { Shop } from './views/Shop.tsx';
import { Settings } from './views/Settings.tsx';

const defaultPerson = (name: string) => ({ name, daily: [8, 8, 8, 8, 8, 8, 8], weekly: 40 });

export function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [userId, setUserId] = useState<string | null | undefined>(DEMO ? 'demo-a' : undefined);
  const [problem, setProblem] = useState('');

  useEffect(() => {
    if (!supabase) return;
    // Without signal an expired session cannot be refreshed; keep showing this device's copy.
    const remember = (id: string) => { localStorage.setItem('planner-user', id); setUserId(id); };
    void supabase.auth.getSession().then(({ data, error }) => {
      if (data.session) remember(data.session.user.id);
      else setUserId(error ? localStorage.getItem('planner-user') : null);
    });
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      if (s) remember(s.user.id);
      else if (event === 'SIGNED_OUT') { localStorage.removeItem('planner-user'); setUserId(null); }
    });
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!userId) { setSession(null); return; }
    const store = new Store(supabase ? supabaseRemote(supabase) : demoRemote(), localStorageFor('planner-data'));
    const me = DEMO ? 'person:demo-a' : `person:${userId}`;
    let live = true;
    let timer: number | undefined;
    const tick = () => { if (document.visibilityState === 'visible') void store.sync(); };
    const show = () => setSession({ store, me, signOut: async () => {
      await store.sync();
      if (store.pending && !confirm('Some changes have not reached the server and will be lost. Sign out anyway?')) return;
      localStorage.removeItem('planner-data');
      await supabase?.auth.signOut();
    } });

    // With a copy on the device, show it at once and check with the server behind it.
    if (store.get('person', me)) show();

    void (async () => {
      if (supabase && navigator.onLine) {
        const { data, error } = await supabase.rpc('is_member');
        if (live && !error && data !== true) {
          setProblem('This account is signed in but is not one of the two planner members.');
          return;
        }
      }
      await store.sync();
      if (!live) return; // a superseded run must not write anything
      if (DEMO) seedDemo(store);
      // Create my profile only once the server has confirmed there is none.
      else if (store.synced && !store.get('person', me)) store.put('person', me, defaultPerson('Me'));
      show();
      timer = window.setInterval(tick, 4000);
      addEventListener('online', tick);
      document.addEventListener('visibilitychange', tick);
    })();
    return () => {
      live = false;
      clearInterval(timer);
      removeEventListener('online', tick);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [userId]);

  if (!CONFIGURED) return <main><h1>Not set up yet</h1><p>The app was built without its Supabase settings. See docs/SETUP.md.</p></main>;
  if (userId === null) return <SignIn />;
  if (problem) return <main><h1>No access</h1><p>{problem}</p><button onClick={() => void supabase?.auth.signOut()}>Sign out</button></main>;
  if (!session) return <main><p>Loading…</p></main>;
  return <SessionContext.Provider value={session}><Shell /></SessionContext.Provider>;
}

function SignIn() {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const run = async (task: () => Promise<{ error: { message: string } | null }>) => {
    setBusy(true); setError('');
    try { const { error } = await task(); if (error) setError(error.message); }
    catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  };
  const password = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    void run(() => supabase!.auth.signInWithPassword({ email: String(f.get('email')), password: String(f.get('password')) }));
  };
  return (
    <main>
      <h1>Week planner</h1>
      <button className="primary" disabled={busy} onClick={() => void run(() => supabase!.auth.signInWithPasskey())}>Sign in with passkey</button>
      <details className="card">
        <summary>First time, or passkey not working?</summary>
        <form onSubmit={password} className="stack">
          <label>Email<input name="email" type="email" autoComplete="username" required /></label>
          <label>Password<input name="password" type="password" autoComplete="current-password" required /></label>
          <button disabled={busy}>Sign in with password</button>
        </form>
      </details>
      {error && <p className="warn" role="alert">{error}</p>}
    </main>
  );
}

function Shell() {
  const { store } = useData();
  const [view = 'week', arg] = useRoute();
  const page = view || 'week';
  const tab = page === 'day' ? 'week' : page === 'recipe' || page === 'edit' ? 'recipes' : page;
  return (
    <>
      <main>
        {store.status === 'offline' && <p className="banner">Offline. Changes are saved here and sent later.</p>}
        {store.status === 'error' && <p className="banner warn" role="alert">Could not sync: {store.error}</p>}
        {store.state.conflicts.map((c) => (
          <div className="card" key={c.mine.id} role="alert">
            <strong>You both changed “{(c.mine.data as { title?: string; name?: string }).title ?? (c.mine.data as { name?: string }).name}”.</strong>
            <details><summary>Compare</summary>
              <p>Yours:</p><pre>{JSON.stringify(c.mine.data, null, 2)}</pre>
              <p>Theirs:</p><pre>{JSON.stringify(c.theirs.data, null, 2)}</pre>
            </details>
            <div className="row">
              <button onClick={() => store.resolve(c.mine.id, 'mine')}>Keep mine</button>
              <button onClick={() => store.resolve(c.mine.id, 'theirs')}>Keep theirs</button>
            </div>
          </div>
        ))}
        {page === 'day' && arg ? <Day key={arg} date={arg} />
          : page === 'recipes' ? <Recipes />
          : page === 'recipe' && arg ? <RecipeView id={decodeURIComponent(arg)} />
          : page === 'edit' && arg ? <RecipeEdit key={arg} id={decodeURIComponent(arg)} />
          : page === 'shop' ? <Shop />
          : page === 'settings' ? <Settings />
          : <Week />}
      </main>
      <nav>
        {([['week', 'Week'], ['recipes', 'Recipes'], ['shop', 'Shop'], ['settings', 'Settings']] as const).map(([id, name]) => (
          <button key={id} aria-current={tab === id ? 'page' : undefined} onClick={() => go(`/${id}`)}>{name}</button>
        ))}
      </nav>
    </>
  );
}
