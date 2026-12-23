import { weekDates } from './dates.ts';
import { foodInfo, formatAmount, parseIngredient, type Section } from './food.ts';
import type { World } from './planning.ts';

export interface ShopLine {
  key: string; name: string; section: Section; staple: boolean;
  amounts: Record<string, number>; // unit -> quantity; units that cannot be converted stay apart
  from: string[];
}

export function shoppingList(world: World, start: string): ShopLine[] {
  const week = new Set(weekDates(start));
  const lines = new Map<string, ShopLine>();
  const meals = world.meals.filter((m) => m.kind === 'cook' && week.has(m.date)).sort((a, b) => a.date.localeCompare(b.date));
  for (const meal of meals) {
    const recipe = world.recipes.find((r) => r.id === meal.recipeId);
    if (!recipe) continue;
    const factor = meal.portionsCooked / (recipe.servings || meal.portionsCooked || 1);
    for (const text of recipe.ingredients) {
      if (!text.trim() || /:$/.test(text.trim())) continue; // sub-headings such as "For the sauce:"
      const { qty, unit, name, key } = parseIngredient(text);
      let line = lines.get(key);
      if (!line) {
        const { section, staple } = foodInfo(key);
        lines.set(key, (line = { key, name, section, staple, amounts: {}, from: [] }));
      }
      if (qty !== null) line.amounts[unit] = (line.amounts[unit] ?? 0) + qty * factor;
      if (!line.from.includes(recipe.title)) line.from.push(recipe.title);
    }
  }
  return [...lines.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export const amountText = (amounts: Record<string, number>) =>
  Object.entries(amounts).map(([unit, qty]) => formatAmount(qty, unit)).join(' + ');

/** True when more is needed now than when the item was ticked off. */
export const grew = (now: Record<string, number>, then: Record<string, number>) =>
  Object.entries(now).some(([unit, qty]) => qty > (then[unit] ?? 0) + 0.001);
