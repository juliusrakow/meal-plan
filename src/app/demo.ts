// Sample content for demo mode only.
import { blankRecipe } from '../shared/importRecipe.ts';
import type { Store } from './store.ts';

export function seedDemo(store: Store) {
  if (store.list('person').length) return;
  store.put('person', 'person:demo-a', { name: 'Alex', daily: [8, 8, 8, 8, 8, 8, 8], weekly: 34 });
  store.put('person', 'person:demo-b', { name: 'Sam', daily: [7, 7, 7, 7, 7, 7, 7], weekly: 28 });
  const recipe = (id: string, title: string, effort: number, ingredients: string[], steps: string[]) =>
    store.put('recipe', `recipe:${id}`, { ...blankRecipe(), title, effort, ingredients, steps });
  recipe('salmon', 'Lemon salmon with fennel', 3, ['300 g salmon fillet', '2 fennel bulbs', '1 lemon', '500 g potatoes', '2 tbsp olive oil'], ['Roast the vegetables.', 'Add the salmon and roast 12 minutes.']);
  recipe('mapo', 'Mapo tofu 麻婆豆腐', 2, ['400 g tofu', '200 g minced pork', '4 spring onions', '300 g rice'], ['Fry the pork.', 'Add sauce and tofu.']);
  recipe('spaetzle', 'Käsespätzle', 5, ['400 g flour', '4 eggs', '250 g mountain cheese', '3 onions', 'salt'], ['Make the batter.', 'Layer with cheese and onions.']);
  recipe('soup', 'Fennel and potato soup', 2, ['1 fennel', '400 g potatoes', '1 onion', '100 g crème fraîche'], ['Simmer.', 'Blend.']);
  store.put('task', 'task:laundry', { title: 'Laundry', perWeek: 2, energy: { 'person:demo-a': 2, 'person:demo-b': 3 } });
  store.put('task', 'task:ironing', { title: 'Ironing', perWeek: 1, energy: { 'person:demo-a': 2, 'person:demo-b': 4 } });
}
