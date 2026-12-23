import { useState, type FormEvent } from 'react';
import { blankRecipe, recipeFromJsonLd, recipeFromText } from '../../shared/importRecipe.ts';
import { formatAmount, parseIngredient } from '../../shared/food.ts';
import { keepDays } from '../../shared/planning.ts';
import type { Recipe } from '../../shared/types.ts';
import { go, newId, useData } from '../context.ts';
import { supabase } from '../remote.ts';
import { PointsInputs, readPoints, Stepper } from '../ui.tsx';

const fold = (s: string) => s.normalize('NFKD').replace(/\p{M}/gu, '').toLocaleLowerCase();
const open = (id: string) => go(`/recipe/${encodeURIComponent(id)}`);

// A freshly imported recipe waits here until it is reviewed and saved.
let draft: Recipe | null = null;

export function Recipes() {
  const { world } = useData();
  const [query, setQuery] = useState('');
  const [url, setUrl] = useState('');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const review = (r: Recipe) => { draft = r; go('/edit/new'); };

  async function importUrl(e: FormEvent) {
    e.preventDefault();
    if (!supabase) { setError('Import needs the real server; it is off in demo mode.'); return; }
    setBusy(true); setError('');
    const { data, error } = await supabase.functions.invoke('import-recipe', { body: { url: url.trim() } });
    setBusy(false);
    if (error) {
      const detail = await (error.context as Response | undefined)?.json?.().catch(() => null);
      setError(detail?.error ?? 'Could not import that page. Paste the text instead.');
      return;
    }
    const recipe = recipeFromJsonLd(data.blocks, url.trim());
    if (recipe) review(recipe);
    else setError('That page has no recipe data. Paste the text instead.');
  }

  const hits = world.recipes.filter((r) => fold([r.title, ...r.tags, ...r.ingredients].join(' ')).includes(fold(query)));
  return (
    <>
      <h1>Recipes</h1>
      <details className="card">
        <summary>Add a recipe</summary>
        <form className="stack" onSubmit={importUrl}>
          <label>Web address<input type="url" required value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" /></label>
          <button className="primary" disabled={busy}>{busy ? 'Reading…' : 'Import'}</button>
          {error && <p className="warn" role="alert">{error}</p>}
        </form>
        <form className="stack" onSubmit={(e) => { e.preventDefault(); if (text.trim()) review(recipeFromText(text)); }}>
          <label>Or paste text, with “Ingredients” and “Method” headings<textarea rows={4} value={text} onChange={(e) => setText(e.target.value)} /></label>
          <button>Use this text</button>
        </form>
        <button onClick={() => review(blankRecipe())}>Type it in</button>
      </details>
      <label>Search<input type="search" value={query} onChange={(e) => setQuery(e.target.value)} /></label>
      {hits.map((r) => (
        <button key={r.id} className="card option" onClick={() => open(r.id)}>
          <strong>{r.title}</strong>
          <span className="muted">{[r.minutes && `${r.minutes} min`, `effort ${r.effort}`, ...r.tags].filter(Boolean).join(' · ')}</span>
        </button>
      ))}
      {hits.length === 0 && <p className="muted">{world.recipes.length ? 'Nothing matches.' : 'No recipes yet.'}</p>}
    </>
  );
}

export function RecipeView({ id }: { id: string }) {
  const { store } = useData();
  const recipe = store.get('recipe', id);
  const [portions, setPortions] = useState(recipe?.cookPortions ?? 4);
  if (!recipe) return <p>This recipe no longer exists.</p>;
  const factor = portions / (recipe.servings || portions);
  const source = recipe.sourceUrl && /^https?:\/\//i.test(recipe.sourceUrl) ? recipe.sourceUrl : undefined;
  return (
    <>
      <button className="link" onClick={() => go('/recipes')}>‹ Recipes</button>
      <h1>{recipe.title}</h1>
      <p className="muted">{[recipe.minutes && `${recipe.minutes} min`, `written for ${recipe.servings}`, `cook within ${keepDays(recipe)} days of shopping`].filter(Boolean).join(' · ')}</p>
      {source && <a href={source} target="_blank" rel="noreferrer noopener">Original page</a>}
      <section className="card"><Stepper label="Portions" value={portions} min={1} onChange={setPortions} /></section>
      <section className="card note">
        <h2>Our notes</h2>
        <NoteEditor id={id} />
      </section>
      <section className="card">
        <h2>Ingredients</h2>
        <ul>
          {recipe.ingredients.map((line, i) => {
            const p = parseIngredient(line);
            return <li key={i}>{factor === 1 || p.qty === null ? line : `${formatAmount(p.qty * factor, p.unit)} ${p.name}`}</li>;
          })}
        </ul>
      </section>
      <section className="card"><h2>Method</h2><ol>{recipe.steps.map((s, i) => <li key={i}>{s}</li>)}</ol></section>
      <button onClick={() => go(`/edit/${encodeURIComponent(id)}`)}>Edit recipe</button>
    </>
  );
}

function NoteEditor({ id }: { id: string }) {
  const { store } = useData();
  const recipe = store.get('recipe', id)!;
  const [editing, setEditing] = useState<{ text: string; base: number } | null>(null);
  if (!editing) return (
    <>
      <p className="pre">{recipe.notes || <span className="muted">Nothing yet.</span>}</p>
      <button onClick={() => setEditing({ text: recipe.notes, base: store.version(id) })}>Edit notes</button>
    </>
  );
  return (
    <form className="stack" onSubmit={(e) => { e.preventDefault(); store.put('recipe', id, { ...recipe, notes: editing.text }, editing.base); setEditing(null); }}>
      <textarea aria-label="Our notes" rows={5} autoFocus value={editing.text} onChange={(e) => setEditing({ ...editing, text: e.target.value })} />
      <div className="row"><button className="primary">Save</button><button type="button" onClick={() => setEditing(null)}>Cancel</button></div>
    </form>
  );
}

export function RecipeEdit({ id }: { id: string }) {
  const { store, world } = useData();
  const existing = id === 'new' ? undefined : store.get('recipe', id);
  // Freeze what the form opened with, so a sync cannot shift it underneath the typing.
  const [initial] = useState<Recipe>(() => existing ?? draft ?? blankRecipe());
  const [base] = useState(() => (existing ? store.version(id) : 0));

  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const text = (k: string) => String(f.get(k) ?? '').trim();
    const lines = (k: string) => text(k).split('\n').map((l) => l.trim()).filter(Boolean);
    const num = (k: string) => (text(k) === '' ? undefined : Number(text(k)));
    const target = existing ? id : newId('recipe');
    store.put('recipe', target, {
      ...initial,
      title: text('title'), sourceUrl: text('sourceUrl') || undefined,
      servings: num('servings') ?? 4, cookPortions: num('cookPortions') ?? 4, eatPortions: num('eatPortions') ?? 2,
      effort: num('effort') ?? 0, effortBy: readPoints(f, world.people), keepDays: num('keepDays'), leftoverDays: num('leftoverDays') ?? 3,
      minutes: num('minutes'), tags: text('tags').split(',').map((t) => t.trim()).filter(Boolean),
      ingredients: lines('ingredients'), steps: lines('steps'), notes: text('notes'),
    }, existing ? base : undefined);
    draft = null;
    open(target);
  }

  const field = (name: string, label: string, value: number | undefined, min = 0, max = 100) => (
    <label>{label}<input name={name} type="number" min={min} max={max} defaultValue={value ?? ''} /></label>
  );
  return (
    <>
      <button className="link" onClick={() => history.back()}>‹ Back</button>
      <h1>{existing ? 'Edit recipe' : 'New recipe'}</h1>
      <form className="stack card" onSubmit={save}>
        <label>Title<input name="title" required maxLength={200} defaultValue={initial.title} /></label>
        <label>Ingredients, one per line<textarea name="ingredients" rows={8} defaultValue={initial.ingredients.join('\n')} /></label>
        <label>Method, one step per line<textarea name="steps" rows={8} defaultValue={initial.steps.join('\n')} /></label>
        <label>Our notes<textarea name="notes" rows={3} defaultValue={initial.notes} /></label>
        {field('servings', 'Source says it serves', initial.servings, 1)}
        {field('cookPortions', 'We usually cook (portions)', initial.cookPortions, 1)}
        {field('eatPortions', 'Eaten at the first meal', initial.eatPortions, 1)}
        {field('effort', 'Effort (energy points)', initial.effort, 0, 20)}
        <PointsInputs people={world.people} values={initial.effortBy} hint="Only if it differs for one of you." />
        {field('keepDays', 'Cook within days of shopping (empty = from ingredients)', initial.keepDays, 0, 365)}
        {field('leftoverDays', 'Leftovers keep (days)', initial.leftoverDays, 0, 90)}
        {field('minutes', 'Minutes', initial.minutes, 0, 2000)}
        <label>Tags, comma separated<input name="tags" defaultValue={initial.tags.join(', ')} /></label>
        <label>Source<input name="sourceUrl" type="url" defaultValue={initial.sourceUrl ?? ''} /></label>
        <button className="primary">Save recipe</button>
        {existing && <button type="button" className="warn" onClick={() => { if (confirm(`Delete “${existing.title}”?`)) { store.remove(id); go('/recipes'); } }}>Delete recipe</button>}
      </form>
    </>
  );
}
