import { useState } from 'react';
import { addDays, label } from '../../shared/dates.ts';
import { SECTIONS } from '../../shared/food.ts';
import { amountText, grew, shoppingList, type ShopLine } from '../../shared/shopping.ts';
import { newId, useData, useWeek } from '../context.ts';

export function Shop() {
  const { world, store, weekStartDay } = useData();
  const { start, setStart } = useWeek(weekStartDay);
  const [text, setText] = useState('');
  const lines = shoppingList(world, start);
  const extras = store.list('extra').filter((e) => e.week === start).sort((a, b) => a.text.localeCompare(b.text));
  const tickOf = (l: ShopLine) => store.get('tick', `tick:${start}:${l.key}`);
  const remaining = lines.filter((l) => !l.staple && !(tickOf(l)?.on && !grew(l.amounts, tickOf(l)!.amounts))).length + extras.filter((e) => !e.done).length;

  const row = (l: ShopLine) => {
    const tick = tickOf(l);
    const more = !!tick?.on && grew(l.amounts, tick.amounts);
    const on = !!tick?.on && !more;
    return (
      <label key={l.key} className={`item${on ? ' done' : ''}`}>
        <input type="checkbox" checked={on} onChange={() => store.put('tick', `tick:${start}:${l.key}`, { week: start, key: l.key, amounts: l.amounts, on: !on })} />
        <span className="grow"><span className="name">{l.name}</span><span className="muted">{l.from.join(', ')}</span>{more && <span className="warn">You need more than when you ticked it</span>}</span>
        <strong>{amountText(l.amounts)}</strong>
      </label>
    );
  };

  return (
    <>
      <div className="row between">
        <button aria-label="Previous week" onClick={() => setStart(addDays(start, -7))}>‹</button>
        <h1>Shop, {label(start, { day: 'numeric', month: 'short' })}</h1>
        <button aria-label="Next week" onClick={() => setStart(addDays(start, 7))}>›</button>
      </div>
      <p className="muted">{remaining} still to get</p>
      <form className="row" onSubmit={(e) => { e.preventDefault(); if (text.trim()) { store.put('extra', newId('extra'), { week: start, text: text.trim(), done: false }); setText(''); } }}>
        <input aria-label="Add item" placeholder="Add an item…" value={text} onChange={(e) => setText(e.target.value)} maxLength={100} />
        <button>Add</button>
      </form>
      {extras.length > 0 && (
        <section className="card">
          <h2>Added by hand</h2>
          {extras.map((e) => (
            <div className="row" key={e.id}>
              <label className={`item grow${e.done ? ' done' : ''}`}><input type="checkbox" checked={e.done} onChange={() => store.put('extra', e.id, { ...e, done: !e.done })} /><span className="name grow">{e.text}</span></label>
              <button aria-label={`Remove ${e.text}`} onClick={() => store.remove(e.id)}>×</button>
            </div>
          ))}
        </section>
      )}
      {SECTIONS.map((section) => {
        const inSection = lines.filter((l) => !l.staple && l.section === section);
        return inSection.length > 0 && <section className="card" key={section}><h2>{section}</h2>{inSection.map(row)}</section>;
      })}
      {lines.some((l) => l.staple) && <section className="card"><h2>Check you have</h2>{lines.filter((l) => l.staple).map(row)}</section>}
      {lines.length === 0 && <p className="muted">Plan some dinners and their ingredients appear here.</p>}
    </>
  );
}
