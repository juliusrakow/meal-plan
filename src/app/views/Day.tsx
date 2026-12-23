import { useState, type FormEvent } from 'react';
import { label, weekDates, weekStart } from '../../shared/dates.ts';
import {
  activitiesOn, blockedOn, cookEnergy, dailyBudget, dayLoad, leftoverSources, mealTitle, mealWarnings, moveMeal, suggest,
} from '../../shared/planning.ts';
import type { Item, Meal, Slot } from '../../shared/types.ts';
import { go, newId, useData } from '../context.ts';
import { PointsInputs, readPoints, Stepper } from '../ui.tsx';

export function Day({ date }: { date: string }) {
  const { world, store, weekStartDay, me } = useData();
  const start = weekStart(date, weekStartDay);
  const load = dayLoad(world, date);
  const blocked = blockedOn(world, date);

  return (
    <>
      <button className="link" onClick={() => go('/week')}>‹ Week</button>
      <h1>{label(date, { weekday: 'long', day: 'numeric', month: 'long' })}</h1>
      <section className="card">
        {world.people.map((p) => (
          <div className="row between" key={p.id}><span>{p.name}{blocked.has(p.id) ? ' (blocked)' : ''}</span>
            <strong className={load[p.id] > dailyBudget(p, date) ? 'warn' : ''}>{load[p.id]} of {dailyBudget(p, date)}{load[p.id] > dailyBudget(p, date) ? ', over' : ''}</strong></div>
        ))}
      </section>

      <MealCard date={date} slot="dinner" start={start} />
      <MealCard date={date} slot="lunch" start={start} />

      <section className="card">
        <h2>Tasks</h2>
        {world.tasks.length === 0 && <p className="muted">Add chores such as laundry under Settings.</p>}
        {world.tasks.map((t) => {
          const placed = world.placements.find((p) => p.taskId === t.id && p.date === date);
          const done = world.placements.filter((p) => p.taskId === t.id && weekDates(start).includes(p.date)).length;
          return (
            <button key={t.id} aria-pressed={!!placed} className="row between"
              onClick={() => placed ? store.remove(placed.id)
                : store.put('placement', `placement:${t.id}:${date}`, { taskId: t.id, date, title: t.title, energy: t.energy })}>
              <span>{t.title}</span><span className="muted">{placed ? '✓ this day' : 'Add'} · {done}/{t.perWeek} this week</span>
            </button>
          );
        })}
      </section>

      <section className="card">
        <h2>Activities</h2>
        {activitiesOn(world, date).map((a) => (
          <div className="row between" key={a.id}>
            <span>{a.time ? `${a.time} ` : ''}{a.title}{a.repeatWeekly ? ' (weekly)' : ''}</span>
            <span className="row">
              {a.repeatWeekly && <button onClick={() => store.put('activity', a.id, { ...a, skip: [...a.skip, date] })}>Skip this day</button>}
              <button onClick={() => confirm(`Remove “${a.title}”${a.repeatWeekly ? ' from every week' : ''}?`) && store.remove(a.id)}>Remove</button>
            </span>
          </div>
        ))}
        <AddActivity date={date} />
      </section>

      <section className="card">
        <h2>Blocked time</h2>
        {world.blocks.filter((b) => b.date === date).map((b) => (
          <div className="row between" key={b.id}>
            <span>{b.who.map((w) => world.people.find((p) => p.id === w)?.name).join(' & ')}, {b.part === 'day' ? 'all day' : 'evening'}{b.reason && `: ${b.reason}`}</span>
            <button onClick={() => store.remove(b.id)}>Remove</button>
          </div>
        ))}
        <details>
          <summary>Block time</summary>
          <form className="stack" onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const who = f.getAll('who').map(String);
            if (!who.length) return;
            store.put('block', newId('block'), { date, who, part: f.get('part') === 'day' ? 'day' : 'evening', reason: String(f.get('reason')).trim() });
            e.currentTarget.reset();
          }}>
            <fieldset><legend>Who</legend>{world.people.map((p) => <label className="check" key={p.id}><input type="checkbox" name="who" value={p.id} defaultChecked={p.id === me} />{p.name}</label>)}</fieldset>
            <label>When<select name="part"><option value="evening">Evening</option><option value="day">Whole day</option></select></label>
            <label>Reason<input name="reason" maxLength={100} /></label>
            <button>Block</button>
          </form>
        </details>
      </section>
    </>
  );
}

function AddActivity({ date }: { date: string }) {
  const { world, store } = useData();
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    store.put('activity', newId('activity'), {
      date, title: String(f.get('title')).trim(), time: String(f.get('time')), repeatWeekly: f.get('repeat') === 'on', skip: [],
      energy: readPoints(f, world.people),
    });
    e.currentTarget.reset();
  };
  return (
    <details>
      <summary>Add activity</summary>
      <form className="stack" onSubmit={submit}>
        <label>What<input name="title" required maxLength={100} /></label>
        <label>Time<input name="time" type="time" /></label>
        <PointsInputs people={world.people} hint="Leave empty if not taking part. Negative numbers give energy back." />
        <label className="check"><input type="checkbox" name="repeat" />Every week</label>
        <button>Add</button>
      </form>
    </details>
  );
}

function MealCard({ date, slot, start }: { date: string; slot: Slot; start: string }) {
  const { world, store, me } = useData();
  const id = `meal:${date}:${slot}`; // one meal per slot, so both phones edit the same item
  const meal = store.get('meal', id);
  const [picking, setPicking] = useState(false);
  const [query, setQuery] = useState('');
  const [other, setOther] = useState('');
  const blocked = blockedOn(world, date);
  const free = world.people.filter((p) => !blocked.has(p.id));
  const defaultCooks = meal?.cooks.length ? meal.cooks : [(free.find((p) => p.id === me) ?? free[0] ?? world.people[0])?.id].filter(Boolean);
  const save = (m: Omit<Meal, 'date' | 'slot'>) => { store.put('meal', id, { ...m, date, slot }); setPicking(false); setQuery(''); setOther(''); };
  const recipe = meal?.kind === 'cook' ? store.get('recipe', meal.recipeId!) : undefined;
  const name = slot === 'dinner' ? 'Dinner' : 'Lunch';

  const chooseRecipe = (r: Item<'recipe'>) => save({
    kind: 'cook', recipeId: r.id, title: r.title, cooks: defaultCooks, energy: cookEnergy(r, defaultCooks),
    portionsCooked: r.cookPortions, portionsEaten: r.eatPortions,
  });
  const free_ = (kind: Meal['kind'], title = '') => save({ kind, title, cooks: [], energy: {}, portionsCooked: 0, portionsEaten: 0 });
  const setCooks = (cooks: string[]) => recipe && store.put('meal', id, { ...meal!, cooks, energy: cookEnergy(recipe, cooks) });
  const suggestions = picking ? suggest(world, date, start, defaultCooks, id).filter((s) =>
    (s.recipe.title + ' ' + s.recipe.tags.join(' ') + ' ' + s.recipe.ingredients.join(' ')).normalize('NFC').toLocaleLowerCase().includes(query.normalize('NFC').toLocaleLowerCase())) : [];

  return (
    <section className="card">
      <div className="row between"><h2>{name}</h2>
        {!picking && <button onClick={() => setPicking(true)}>{meal ? 'Change' : 'Choose'}</button>}</div>
      {meal && (
        <>
          <strong>{mealTitle(world, meal)}</strong>
          {mealWarnings(world, meal, start).map((w) => <span key={w} className="warn">{w}</span>)}
          {meal.kind === 'cook' && recipe && (
            <>
              <div className="row wrap" role="group" aria-label="Cook">
                {world.people.map((p) => <button key={p.id} aria-pressed={meal.cooks.length === 1 && meal.cooks[0] === p.id} onClick={() => setCooks([p.id])}>{p.name}</button>)}
                {world.people.length > 1 && <button aria-pressed={meal.cooks.length > 1} onClick={() => setCooks(world.people.map((p) => p.id))}>Both</button>}
              </div>
              <Stepper label="Cook portions" value={meal.portionsCooked} min={1} onChange={(n) => store.put('meal', id, { ...meal, portionsCooked: n })} />
              <Stepper label="Eat at this meal" value={meal.portionsEaten} min={1} onChange={(n) => store.put('meal', id, { ...meal, portionsEaten: n })} />
              <button onClick={() => go(`/recipe/${encodeURIComponent(recipe.id)}`)}>Open recipe</button>
            </>
          )}
          {meal.kind === 'leftover' && <Stepper label="Portions" value={meal.portionsEaten} min={1} onChange={(n) => store.put('meal', id, { ...meal, portionsEaten: n })} />}
          <label>Move or swap to
            <select value={date} onChange={(e) => {
              for (const change of moveMeal(world, id, e.target.value))
                change.meal ? store.put('meal', change.id, change.meal) : store.remove(change.id);
            }}>
              {weekDates(start).map((d) => {
                const there = world.meals.find((m) => m.date === d && m.slot === slot);
                return <option key={d} value={d}>{label(d, { weekday: 'long' })}{d !== date && there ? `: swap with ${mealTitle(world, there)}` : ''}</option>;
              })}
            </select>
          </label>
          <button className="link" onClick={() => store.remove(id)}>Clear {name.toLowerCase()}</button>
        </>
      )}
      {picking && (
        <div className="stack">
          {leftoverSources(world, date, id).map(({ meal: source, spare }) => (
            <button key={source.id} className="option" onClick={() => save({ kind: 'leftover', sourceId: source.id, recipeId: source.recipeId, cooks: [], energy: {}, portionsCooked: 0, portionsEaten: Math.min(spare, 2) })}>
              <strong>Leftover {mealTitle(world, source)}</strong><span className="muted">{spare} portions from {label(source.date, { weekday: 'long' })}</span>
            </button>
          ))}
          <label>Find a recipe<input value={query} onChange={(e) => setQuery(e.target.value)} type="search" /></label>
          {suggestions.slice(0, query ? 30 : 6).map((s) => (
            <button key={s.recipe.id} className="option" onClick={() => chooseRecipe(s.recipe)}>
              <strong>{s.recipe.title}</strong><span className="muted">{s.reasons.join(' · ')}</span>
            </button>
          ))}
          {world.recipes.length === 0 && <button onClick={() => go('/edit/new')}>Add your first recipe</button>}
          <div className="row wrap">
            <button onClick={() => free_('out')}>Eating out</button>
            <button onClick={() => free_('order')}>Order in</button>
          </div>
          <form className="row" onSubmit={(e) => { e.preventDefault(); if (other.trim()) free_('other', other.trim()); }}>
            <input aria-label="Something else" placeholder="Something else…" value={other} onChange={(e) => setOther(e.target.value)} maxLength={100} />
            <button>Add</button>
          </form>
          <button className="link" onClick={() => setPicking(false)}>Cancel</button>
        </div>
      )}
    </section>
  );
}
