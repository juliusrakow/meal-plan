import type { Item, Points } from '../shared/types.ts';

export function Stepper({ label, value, min = 0, onChange }: { label: string; value: number; min?: number; onChange: (n: number) => void }) {
  return (
    <div className="row between"><span>{label}: <strong>{value}</strong></span>
      <span className="row">
        <button aria-label={`Less: ${label}`} disabled={value <= min} onClick={() => onChange(value - 1)}>−</button>
        <button aria-label={`More: ${label}`} onClick={() => onChange(value + 1)}>+</button>
      </span>
    </div>
  );
}

export function PointsInputs({ people, values = {}, hint }: { people: Item<'person'>[]; values?: Points; hint?: string }) {
  return (
    <fieldset>
      <legend>Energy points</legend>
      {hint && <p className="muted">{hint}</p>}
      {people.map((p) => <label key={p.id}>{p.name}<input name={`points:${p.id}`} type="number" min={-20} max={20} defaultValue={values[p.id] ?? ''} /></label>)}
    </fieldset>
  );
}

export function readPoints(form: FormData, people: Item<'person'>[]): Points {
  const out: Points = {};
  for (const p of people) {
    const v = String(form.get(`points:${p.id}`) ?? '').trim();
    if (v !== '' && Number.isFinite(Number(v))) out[p.id] = Number(v);
  }
  return out;
}
