import { addDays, label, today, weekDates } from '../../shared/dates.ts';
import { activitiesOn, blockedOn, dailyBudget, dayLoad, mealTitle, mealWarnings, weekLoad, weekWarnings } from '../../shared/planning.ts';
import { go, PERSON_COLORS, useData, useWeek } from '../context.ts';

export function Week() {
  const { world, weekStartDay } = useData();
  const { start, setStart, current } = useWeek(weekStartDay);
  const total = weekLoad(world, start);
  // Days already past need no more planning.
  const warnings = weekWarnings(world, start).filter((w) => !w.date || w.date >= today());
  const unplaced = world.tasks
    .map((t) => ({ t, left: t.perWeek - world.placements.filter((p) => p.taskId === t.id && weekDates(start).includes(p.date)).length }))
    .filter((x) => x.left > 0);

  return (
    <>
      <div className="row between">
        <button aria-label="Previous week" onClick={() => setStart(addDays(start, -7))}>‹</button>
        <h1>Week of {label(start, { day: 'numeric', month: 'short' })}</h1>
        <button aria-label="Next week" onClick={() => setStart(addDays(start, 7))}>›</button>
      </div>
      {start !== current && <button onClick={() => setStart(current)}>Back to this week</button>}

      <section className="card" aria-label="Weekly energy">
        {world.people.map((p, i) => (
          <div key={p.id}>
            <div className="row between"><strong>{p.name}</strong>
              <span className={total[p.id] > p.weekly ? 'warn' : ''}>{total[p.id]} of {p.weekly} points{total[p.id] > p.weekly ? ', over' : ''}</span></div>
            <div className="bar"><div style={{ width: `${Math.max(0, Math.min(100, (total[p.id] / (p.weekly || 1)) * 100))}%`, background: total[p.id] > p.weekly ? 'var(--warn)' : PERSON_COLORS[i] }} /></div>
          </div>
        ))}
      </section>

      {unplaced.length > 0 && <p className="muted">To place: {unplaced.map((x) => `${x.t.title} ×${x.left}`).join(', ')}</p>}

      {weekDates(start).map((date) => {
        const load = dayLoad(world, date);
        const meals = world.meals.filter((m) => m.date === date);
        const dinner = meals.find((m) => m.slot === 'dinner');
        const blocked = blockedOn(world, date);
        const also = [
          ...meals.filter((m) => m.slot === 'lunch').map((m) => `Lunch: ${mealTitle(world, m)}`),
          ...activitiesOn(world, date).map((a) => a.title),
          ...world.placements.filter((p) => p.date === date).map((p) => p.title),
          ...world.blocks.filter((b) => b.date === date).map((b) => `${b.who.map((w) => world.people.find((p) => p.id === w)?.name).join(' & ')} blocked${b.reason ? `: ${b.reason}` : ''}`),
        ];
        const warning = [...new Set(meals.flatMap((m) => mealWarnings(world, m, start)))][0];
        return (
          <button key={date} className={`card day${date === today() ? ' today' : ''}`} onClick={() => go(`/day/${date}`)}>
            <span className="date"><span>{label(date, { weekday: 'short' })}</span><strong>{label(date, { day: 'numeric' })}</strong></span>
            <span className="grow">
              <strong>{dinner ? mealTitle(world, dinner) : blocked.size >= world.people.length ? 'No dinner needed' : 'Choose dinner'}</strong>
              {also.length > 0 && <span className="muted">{also.join(' · ')}</span>}
              {warning && <span className="warn">{warning}</span>}
            </span>
            <span className="loads">
              {world.people.map((p, i) => (
                <span key={p.id} style={{ color: load[p.id] > dailyBudget(p, date) ? 'var(--warn)' : PERSON_COLORS[i] }}>
                  {p.name.slice(0, 1)} {load[p.id]}{load[p.id] > dailyBudget(p, date) ? ' !' : ''}
                </span>
              ))}
            </span>
          </button>
        );
      })}

      {warnings.length > 0 && (
        <section className="card">
          <h2>To check</h2>
          {warnings.map((w, i) => w.date
            ? <button key={i} className="link" onClick={() => go(`/day/${w.date}`)}>{w.text}</button>
            : <p key={i}>{w.text}</p>)}
        </section>
      )}
    </>
  );
}
