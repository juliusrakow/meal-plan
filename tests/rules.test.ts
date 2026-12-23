import { describe, expect, it } from 'vitest';
import { addDays, weekStart } from '../src/shared/dates.ts';
import { foodInfo, formatAmount, parseIngredient } from '../src/shared/food.ts';
import { minutes, recipeFromJsonLd, recipeFromText, blankRecipe } from '../src/shared/importRecipe.ts';
import { cookEnergy, dayLoad, keepDays, leftoverSources, mealWarnings, moveMeal, suggest, weekWarnings, type World } from '../src/shared/planning.ts';
import { grew, shoppingList } from '../src/shared/shopping.ts';
import type { Item } from '../src/shared/types.ts';

const start = '2026-12-26'; // a Saturday
const recipe = (id: string, title: string, ingredients: string[], extra = {}): Item<'recipe'> => ({ ...blankRecipe(), id, title, ingredients, ...extra });
const cook = (id: string, day: number, recipeId: string, extra: Partial<Item<'meal'>> = {}): Item<'meal'> => ({
  id, date: addDays(start, day), slot: 'dinner', kind: 'cook', recipeId, portionsCooked: 4, portionsEaten: 2, cooks: ['a'], energy: { a: 3 }, ...extra,
});
const world = (over: Partial<World> = {}): World => ({
  people: [{ id: 'a', name: 'Ann', daily: [8, 8, 8, 8, 8, 8, 8], weekly: 20 }, { id: 'b', name: 'Bo', daily: [7, 7, 7, 7, 7, 7, 7], weekly: 30 }],
  recipes: [
    recipe('fish', 'Salmon', ['300 g salmon', '1 fennel', '1 tbsp olive oil']),
    recipe('soup', 'Soup', ['2 fennel bulbs', '500g potatoes', 'salt'], { effort: 2 }),
  ],
  meals: [], activities: [], tasks: [], placements: [], blocks: [], ...over,
});

describe('dates', () => {
  it('finds the shopping-day week, including across a year', () => {
    expect(weekStart('2027-01-01', 6)).toBe(start);
    expect(weekStart(start, 6)).toBe(start);
  });
});

describe('ingredients', () => {
  it.each([
    ['300 g salmon fillet', 300, 'g', 'salmon fillet'],
    ['1,5 kg Kartoffeln', 1500, 'g', 'Kartoffeln'],
    ['1 1/2 cups milk', 360, 'ml', 'milk'],
    ['½ lemon', 0.5, '', 'lemon'],
    ['2-3 cloves garlic, crushed', 3, 'clove', 'garlic'],
    ['2 EL Öl', 30, 'ml', 'Öl'],
    ['4 large eggs', 4, '', 'large eggs'],
    ['salt', null, '', 'salt'],
    ['200 g 豆腐', 200, 'g', '豆腐'],
  ])('parses %s', (line, qty, unit, name) => {
    expect(parseIngredient(line)).toMatchObject({ qty, unit, name });
  });
  it('matches singular and plural', () => {
    expect(parseIngredient('2 tomatoes').key).toBe(parseIngredient('1 tomato').key);
    expect(parseIngredient('3 onions').key).toBe('onion');
    expect(parseIngredient('200 g hummus').key).toBe('hummus');
  });
  it('knows perishables and staples', () => {
    expect(foodInfo('salmon fillet').keepDays).toBe(2);
    expect(foodInfo('olive oil').staple).toBe(true);
    expect(foodInfo('red pepper').staple).toBe(false);
    expect(foodInfo('chicken stock').section).toBe('Cupboard');
  });
  it('formats amounts', () => {
    expect(formatAmount(1500, 'g')).toBe('1.5 kg');
    expect(formatAmount(30, 'ml')).toBe('2 tbsp');
  });
});

describe('energy', () => {
  it('uses per-person cost and splits between two cooks', () => {
    expect(cookEnergy({ ...blankRecipe(), effort: 4, effortBy: { b: 6 } }, ['a', 'b'])).toEqual({ a: 2, b: 3 });
  });
  it('adds meals, weekly activities, tasks and restful entries', () => {
    const w = world({
      meals: [cook('m', 7, 'soup')],
      activities: [{ id: 'x', title: 'Bath', date: start, repeatWeekly: true, skip: [], energy: { a: -2 } }],
      placements: [{ id: 'p', taskId: 't', title: 'Ironing', date: addDays(start, 7), energy: { b: 4 } }],
    });
    expect(dayLoad(w, addDays(start, 7))).toEqual({ a: 1, b: 4 });
    expect(dayLoad(w, addDays(start, 1))).toEqual({ a: 0, b: 0 });
  });
  it('flags an over-budget week without blocking', () => {
    const w = world({ meals: [0, 1, 2, 3, 4, 5, 6].map((d) => cook(`m${d}`, d, 'soup')) });
    expect(weekWarnings(w, start).some((x) => x.text.startsWith('Ann is over for the week'))).toBe(true);
  });
});

describe('freshness and leftovers', () => {
  it('takes the most perishable ingredient unless overridden', () => {
    expect(keepDays(world().recipes[0])).toBe(2);
    expect(keepDays({ ...world().recipes[0], keepDays: 5 })).toBe(5);
  });
  it('warns when fish sits too late', () => {
    expect(mealWarnings(world(), cook('m', 3, 'fish'), start)).toContain('Fresh ingredients may not keep this long');
    expect(mealWarnings(world(), cook('m', 2, 'fish'), start)).toEqual([]);
  });
  it('offers spare portions until they are used', () => {
    const source = cook('m', 0, 'soup');
    expect(leftoverSources(world({ meals: [source] }), addDays(start, 2))[0].spare).toBe(2);
    const left: Item<'meal'> = { ...cook('l', 2, 'soup'), kind: 'leftover', sourceId: 'm', portionsCooked: 0, energy: {} };
    expect(leftoverSources(world({ meals: [source, left] }), addDays(start, 3))).toEqual([]);
  });
  it('flags leftovers whose source moved later', () => {
    const left: Item<'meal'> = { ...cook('l', 1, 'soup'), kind: 'leftover', sourceId: 'm' };
    expect(mealWarnings(world({ meals: [cook('m', 2, 'soup'), left] }), left, start)[0]).toMatch(/changed/);
  });
});

describe('moving meals', () => {
  const at = (day: number) => `meal:${addDays(start, day)}:dinner`;
  const source = cook(at(0), 0, 'soup');
  const left: Item<'meal'> = { ...cook(at(3), 3, 'soup'), kind: 'leftover', sourceId: at(0) };

  it('keeps leftovers linked when their source moves', () => {
    const changes = moveMeal(world({ meals: [source, left] }), at(0), addDays(start, 1));
    expect(changes.find((c) => c.id === at(0))!.meal).toBeNull();
    expect(changes.find((c) => c.id === at(1))!.meal).toMatchObject({ date: addDays(start, 1), recipeId: 'soup' });
    expect(changes.find((c) => c.id === at(3))!.meal!.sourceId).toBe(at(1));
  });
  it('swaps two days', () => {
    const changes = moveMeal(world({ meals: [source, cook(at(2), 2, 'fish')] }), at(0), addDays(start, 2));
    expect(changes.find((c) => c.id === at(0))!.meal).toMatchObject({ recipeId: 'fish', date: start });
    expect(changes.find((c) => c.id === at(2))!.meal).toMatchObject({ recipeId: 'soup', date: addDays(start, 2) });
  });
});

describe('suggestions', () => {
  it('explains shared ingredients and ranks fresh meals first', () => {
    const late = suggest(world(), addDays(start, 5), start, ['a']);
    expect(late[0].recipe.id).toBe('soup');
    const sharing = suggest(world({ meals: [cook('m', 0, 'fish')] }), addDays(start, 1), start, ['a']);
    expect(sharing.find((s) => s.recipe.id === 'soup')!.reasons.join()).toContain('shares fennel');
  });
});

describe('shopping list', () => {
  it('scales, combines and ignores other weeks', () => {
    const w = world({ meals: [cook('a', 0, 'soup', { portionsCooked: 8 }), cook('b', 1, 'soup'), cook('c', 9, 'fish')] });
    const list = shoppingList(w, start);
    expect(list.find((l) => l.key === 'potato')!.amounts).toEqual({ g: 1500 });
    expect(list.find((l) => l.key === 'salmon')).toBeUndefined();
    expect(list.find((l) => l.key === 'salt')!.staple).toBe(true);
  });
  it('notices when a ticked amount grows', () => {
    expect(grew({ g: 500 }, { g: 300 })).toBe(true);
    expect(grew({ g: 300 }, { g: 300 })).toBe(false);
  });
});

describe('import', () => {
  it('reads JSON-LD inside a graph', () => {
    const block = JSON.stringify({ '@graph': [{ '@type': 'WebPage' }, { '@type': ['Recipe'], name: 'K&auml;sesp&auml;tzle', recipeYield: '4 servings', totalTime: 'PT1H10M',
      recipeIngredient: ['400 g flour', '4 eggs'], recipeInstructions: [{ '@type': 'HowToSection', name: 'Dough', itemListElement: [{ text: '<p>Beat.</p>' }] }] }] });
    expect(recipeFromJsonLd(['not json', block], 'https://example.com/r')).toMatchObject({
      title: 'Käsespätzle', servings: 4, minutes: 70, ingredients: ['400 g flour', '4 eggs'], steps: ['Dough:', 'Beat.'],
    });
  });
  it('returns null without a recipe', () => expect(recipeFromJsonLd(['{"@type":"Article"}'], 'u')).toBeNull());
  it('reads durations', () => expect(minutes('P0DT45M')).toBe(45));
  it('reads pasted text', () => {
    expect(recipeFromText('Toast\nIngredients:\n- bread\nMethod\n1. Toast it.')).toMatchObject({ title: 'Toast', ingredients: ['bread'], steps: ['Toast it.'] });
  });
});
