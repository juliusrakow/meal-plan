import { useEffect, useState, type FormEvent } from 'react';
import { today } from '../../shared/dates.ts';
import type { Item } from '../../shared/types.ts';
import { newId, useData } from '../context.ts';
import { supabase } from '../remote.ts';
import { PointsInputs, readPoints } from '../ui.tsx';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function Settings() {
  const { world, store, weekStartDay, signOut } = useData();

  function exportData() {
    const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), records: Object.values(store.state.records).filter((r) => !r.deleted) }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `week-planner-${today()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
  }

  return (
    <>
      <h1>Settings</h1>
      {world.people.map((p) => <PersonForm key={`${p.id}:${store.version(p.id)}`} person={p} />)}
      <section className="card">
        <label>Week starts on (your shopping day)
          <select value={weekStartDay} onChange={(e) => store.put('settings', 'settings', { weekStartDay: Number(e.target.value) })}>
            {DAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}
          </select>
        </label>
      </section>
      <section className="card">
        <h2>Regular tasks</h2>
        {world.tasks.map((t) => (
          <div className="row between" key={t.id}>
            <span>{t.title}, {t.perWeek}× a week<span className="muted">{world.people.map((p) => `${p.name} ${t.energy[p.id] ?? 0}`).join(' · ')}</span></span>
            <button onClick={() => confirm(`Remove “${t.title}”?`) && store.remove(t.id)}>Remove</button>
          </div>
        ))}
        <details>
          <summary>Add task</summary>
          <form className="stack" onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            store.put('task', newId('task'), { title: String(f.get('title')).trim(), perWeek: Number(f.get('perWeek')) || 1, energy: readPoints(f, world.people) });
            e.currentTarget.reset();
          }}>
            <label>Task<input name="title" required maxLength={100} placeholder="Laundry" /></label>
            <label>Times a week<input name="perWeek" type="number" min={1} max={7} defaultValue={1} /></label>
            <PointsInputs people={world.people} />
            <button>Add</button>
          </form>
        </details>
      </section>
      {supabase && <Passkeys />}
      <section className="card stack">
        <button onClick={exportData}>Export all data</button>
        <button onClick={() => void signOut()}>Sign out</button>
        <p className="muted">{store.pending ? `${store.pending} changes waiting to be sent` : 'Everything is saved'}</p>
      </section>
    </>
  );
}

function PersonForm({ person }: { person: Item<'person'> }) {
  const { store, me } = useData();
  const [base] = useState(() => store.version(person.id));
  const [saved, setSaved] = useState(false);
  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    store.put('person', person.id, {
      name: String(f.get('name')).trim(), weekly: Number(f.get('weekly')),
      daily: DAYS.map((_, i) => Number(f.get(`day${i}`))),
    }, base);
    setSaved(true);
  }
  return (
    <details className="card" open={person.name === 'Me'}>
      <summary>{person.name}{person.id === me ? ' (you)' : ''}: energy budget</summary>
      <form className="stack" onSubmit={save} onChange={() => setSaved(false)}>
        <label>Name<input name="name" required maxLength={40} defaultValue={person.name} /></label>
        <label>Weekly points<input name="weekly" type="number" min={0} max={500} required defaultValue={person.weekly} /></label>
        <fieldset className="days"><legend>Daily points</legend>
          {[1, 2, 3, 4, 5, 6, 0].map((i) => <label key={i}>{DAYS[i].slice(0, 3)}<input name={`day${i}`} type="number" min={0} max={99} required defaultValue={person.daily[i]} /></label>)}
        </fieldset>
        <button className="primary">{saved ? 'Saved' : 'Save'}</button>
      </form>
    </details>
  );
}

function Passkeys() {
  const [keys, setKeys] = useState<{ id: string; friendly_name?: string; created_at: string }[]>([]);
  const [message, setMessage] = useState('');
  const refresh = () => supabase!.auth.passkey.list().then(({ data }) => setKeys(data ?? []));
  useEffect(() => { void refresh(); }, []);
  const add = async () => {
    try {
      const { error } = await supabase!.auth.registerPasskey();
      setMessage(error ? error.message : 'Passkey added.');
    } catch (e) { setMessage((e as Error).message); }
    void refresh();
  };
  return (
    <section className="card">
      <h2>Your passkeys</h2>
      {keys.map((k) => (
        <div className="row between" key={k.id}>
          <span>{k.friendly_name || 'Passkey'}<span className="muted">added {k.created_at.slice(0, 10)}</span></span>
          <button onClick={() => confirm('Remove this passkey?') && supabase!.auth.passkey.delete({ passkeyId: k.id }).then(refresh)}>Remove</button>
        </div>
      ))}
      <button onClick={() => void add()}>Add a passkey on this device</button>
      {message && <p role="status">{message}</p>}
    </section>
  );
}
