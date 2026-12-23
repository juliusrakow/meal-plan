import { addDays, diffDays, label, weekday, weekDates } from './dates.ts';
import { foodInfo, parseIngredient } from './food.ts';
import type { Item, Meal, PersonId, Points, Recipe } from './types.ts';

export interface World {
  people: Item<'person'>[];
  recipes: Item<'recipe'>[];
  meals: Item<'meal'>[];
  activities: Item<'activity'>[];
  tasks: Item<'task'>[];
  placements: Item<'placement'>[];
  blocks: Item<'block'>[];
}

export function cookEnergy(recipe: Recipe, cooks: PersonId[]): Points {
  const out: Points = {};
  for (const p of cooks) out[p] = Math.ceil((recipe.effortBy[p] ?? recipe.effort) / cooks.length);
  return out;
}

export function activitiesOn(world: World, date: string) {
  return world.activities.filter((a) =>
    a.repeatWeekly
      ? date >= a.date && (!a.until || date <= a.until) && weekday(a.date) === weekday(date) && !a.skip.includes(date)
      : a.date === date);
}

export function dayLoad(world: World, date: string, ignoreMealId?: string): Points {
  const load: Points = Object.fromEntries(world.people.map((p) => [p.id, 0]));
  const entries = [
    ...world.meals.filter((m) => m.date === date && m.id !== ignoreMealId),
    ...activitiesOn(world, date),
    ...world.placements.filter((t) => t.date === date),
  ];
  for (const e of entries) for (const [p, v] of Object.entries(e.energy)) if (p in load) load[p] += v;
  return load;
}

export function weekLoad(world: World, start: string): Points {
  const total: Points = Object.fromEntries(world.people.map((p) => [p.id, 0]));
  for (const d of weekDates(start)) for (const [p, v] of Object.entries(dayLoad(world, d))) total[p] += v;
  return total;
}

export const dailyBudget = (p: Item<'person'>, date: string) => p.daily[weekday(date)];

export function blockedOn(world: World, date: string): Set<PersonId> {
  return new Set(world.blocks.filter((b) => b.date === date).flatMap((b) => b.who));
}

export function sparePortions(world: World, source: Item<'meal'>, ignoreMealId?: string): number {
  const used = world.meals
    .filter((m) => m.kind === 'leftover' && m.sourceId === source.id && m.id !== ignoreMealId)
    .reduce((n, m) => n + m.portionsEaten, 0);
  return source.portionsCooked - source.portionsEaten - used;
}

/** Cooked meals before `date` that still have portions to give. */
export function leftoverSources(world: World, date: string, ignoreMealId?: string) {
  return world.meals
    .filter((m) => m.kind === 'cook' && m.date < date && diffDays(date, m.date) <= 7)
    .map((meal) => ({ meal, spare: sparePortions(world, meal, ignoreMealId) }))
    .filter((s) => s.spare > 0);
}

export function keepDays(recipe: Recipe): number {
  if (recipe.keepDays !== undefined) return recipe.keepDays;
  const days = recipe.ingredients
    .map((line) => foodInfo(parseIngredient(line).key))
    .filter((f) => !f.staple)
    .map((f) => f.keepDays);
  return days.length ? Math.min(...days) : 14;
}

export const mealId = (date: string, slot: Meal['slot']) => `meal:${date}:${slot}`;

/** Moves a meal to another day, swapping with whatever is there. Leftovers stay linked. */
export function moveMeal(world: World, id: string, date: string): { id: string; meal: Meal | null }[] {
  const meal = world.meals.find((m) => m.id === id);
  if (!meal || meal.date === date) return [];
  const target = mealId(date, meal.slot);
  const other = world.meals.find((m) => m.id === target);
  const renamed: Record<string, string> = { [id]: target, ...(other && { [target]: id }) };

  const after = new Map<string, Meal | null>();
  const relink = ({ id: _id, ...m }: Item<'meal'>, on = m.date): Meal =>
    ({ ...m, date: on, ...(m.sourceId && { sourceId: renamed[m.sourceId] ?? m.sourceId }) });
  for (const m of world.meals)
    if (m.id !== id && m.id !== target && m.sourceId && renamed[m.sourceId]) after.set(m.id, relink(m));
  after.set(target, relink(meal, date));
  after.set(id, other ? relink(other, meal.date) : null);
  return [...after].map(([key, value]) => ({ id: key, meal: value }));
}

export function mealTitle(world: World, meal: Meal): string {
  if (meal.kind === 'cook') return world.recipes.find((r) => r.id === meal.recipeId)?.title ?? meal.title ?? 'Recipe removed';
  if (meal.kind === 'leftover') {
    const source = world.meals.find((m) => m.id === meal.sourceId);
    return source ? `Leftover ${mealTitle(world, source)}` : 'Leftovers';
  }
  return meal.title || { out: 'Eating out', order: 'Ordering in', other: 'Something else' }[meal.kind];
}

export function mealWarnings(world: World, meal: Item<'meal'>, start: string): string[] {
  const out: string[] = [];
  const recipe = world.recipes.find((r) => r.id === meal.recipeId);
  if (meal.kind === 'cook' && recipe && diffDays(meal.date, start) > keepDays(recipe))
    out.push('Fresh ingredients may not keep this long');
  if (meal.kind === 'leftover') {
    const source = world.meals.find((m) => m.id === meal.sourceId);
    if (!source || source.kind !== 'cook' || source.date >= meal.date || (meal.recipeId && source.recipeId !== meal.recipeId)) out.push('The meal these leftovers come from has changed');
    else {
      const limit = world.recipes.find((r) => r.id === source.recipeId)?.leftoverDays ?? 3;
      if (diffDays(meal.date, source.date) > limit) out.push(`Leftovers will be more than ${limit} days old`);
      if (sparePortions(world, source) < 0) out.push('More leftover portions planned than cooked');
    }
  }
  if (meal.kind === 'cook') {
    const blocked = blockedOn(world, meal.date);
    for (const p of meal.cooks) if (blocked.has(p)) out.push(`${world.people.find((x) => x.id === p)?.name ?? 'The cook'} is blocked that day`);
  }
  return out;
}

export function weekWarnings(world: World, start: string): { date?: string; text: string }[] {
  const out: { date?: string; text: string }[] = [];
  for (const date of weekDates(start)) {
    const day = label(date, { weekday: 'long' });
    const load = dayLoad(world, date);
    for (const p of world.people)
      if (load[p.id] > dailyBudget(p, date)) out.push({ date, text: `${day}: ${p.name} is over (${load[p.id]} of ${dailyBudget(p, date)})` });
    for (const m of world.meals.filter((x) => x.date === date))
      for (const w of mealWarnings(world, m, start)) out.push({ date, text: `${day}: ${w}` });
    if (!world.meals.some((m) => m.date === date && m.slot === 'dinner') && blockedOn(world, date).size < world.people.length)
      out.push({ date, text: `${day}: no dinner yet` });
  }
  const total = weekLoad(world, start);
  for (const p of world.people) if (total[p.id] > p.weekly) out.push({ text: `${p.name} is over for the week (${total[p.id]} of ${p.weekly})` });
  return out;
}

export interface Suggestion { recipe: Item<'recipe'>; score: number; reasons: string[] }

export function suggest(world: World, date: string, start: string, cooks: PersonId[], mealId?: string): Suggestion[] {
  const load = dayLoad(world, date, mealId);
  const week = new Set(weekDates(start));
  const planned = new Set<string>();
  for (const m of world.meals) {
    if (m.id === mealId || m.kind !== 'cook' || !week.has(m.date)) continue;
    for (const line of world.recipes.find((r) => r.id === m.recipeId)?.ingredients ?? []) {
      const { key } = parseIngredient(line);
      const food = foodInfo(key);
      if (!food.staple && food.keepDays < 30) planned.add(key);
    }
  }
  return world.recipes.map((recipe) => {
    const cost = cookEnergy(recipe, cooks);
    const fits = world.people.every((p) => load[p.id] + (cost[p.id] ?? 0) <= dailyBudget(p, date) || !cost[p.id]);
    const fresh = diffDays(date, start) <= keepDays(recipe);
    const shared = [...new Set(recipe.ingredients.map((l) => parseIngredient(l)).filter((i) => planned.has(i.key)).map((i) => i.name.toLowerCase()))];
    const recent = world.meals.some((m) => m.id !== mealId && m.recipeId === recipe.id && m.date < addDays(date, 1) && diffDays(date, m.date) <= 14);
    const reasons = [fits ? 'Fits the day' : 'Heavy for this day', fresh ? 'keeps until then' : 'may not stay fresh'];
    if (shared.length) reasons.push(`shares ${shared.slice(0, 3).join(', ')}`);
    if (recent) reasons.push('had recently');
    return { recipe, reasons, score: (fits ? 4 : 0) + (fresh ? 6 : 0) + Math.min(shared.length, 3) - (recent ? 3 : 0) };
  }).sort((a, b) => b.score - a.score || a.recipe.title.localeCompare(b.recipe.title));
}
