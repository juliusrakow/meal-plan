// Turns ingredient lines into quantities and knows roughly where food sits in a shop and how long it keeps.
export const SECTIONS = ['Fruit & veg', 'Fish', 'Meat', 'Chilled', 'Bakery', 'Frozen', 'Cupboard', 'Other'] as const;
export type Section = (typeof SECTIONS)[number];

export interface Food { section: Section; keepDays: number; staple: boolean }
export interface Parsed { qty: number | null; unit: string; name: string; key: string }

// unit word -> [canonical unit, factor]
const UNITS: Record<string, [string, number]> = {};
const unit = (canon: string, factor: number, words: string) => words.split(' ').forEach((w) => (UNITS[w] = [canon, factor]));
unit('g', 1, 'g gr gram grams gramm');
unit('g', 1000, 'kg kilo kilos kilogram kilograms');
unit('g', 28.35, 'oz ounce ounces');
unit('g', 453.6, 'lb lbs pound pounds');
unit('ml', 1, 'ml milliliter milliliters millilitre millilitres');
unit('ml', 10, 'cl');
unit('ml', 1000, 'l liter liters litre litres');
unit('ml', 5, 'tsp teaspoon teaspoons tl');
unit('ml', 15, 'tbsp tbs tablespoon tablespoons el');
unit('ml', 240, 'cup cups');
unit('clove', 1, 'clove cloves zehe zehen');
unit('tin', 1, 'tin tins can cans dose dosen');
unit('pinch', 1, 'pinch pinches prise');
unit('bunch', 1, 'bunch bunches bund');
unit('pack', 1, 'pack packs packet packets päckchen');
unit('slice', 1, 'slice slices scheibe scheiben');

const FRACTIONS: Record<string, number> = { '½': 0.5, '¼': 0.25, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': 0.125 };

function number(text: string): number {
  let total = 0;
  for (const part of text.trim().split(/\s+|(?=[½¼¾⅓⅔⅛])/)) {
    if (part in FRACTIONS) total += FRACTIONS[part];
    else if (part.includes('/')) { const [a, b] = part.split('/').map(Number); total += b ? a / b : 0; }
    else total += Number(part.replace(',', '.')) || 0;
  }
  return total;
}

const NUM = String.raw`(?:\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:[.,]\d+)?(?:\s*[½¼¾⅓⅔⅛])?|[½¼¾⅓⅔⅛])`;
const LINE = new RegExp(String.raw`^\s*(${NUM})(?:\s*(?:-|–|to)\s*(${NUM}))?\s*(?:x\s+)?(.*)$`, 'u');

export function nameKey(name: string): string {
  return name.normalize('NFC').toLocaleLowerCase('en')
    .replace(/\b(fresh|large|small|medium|ripe|organic)\b/g, '')
    .replace(/\s+/g, ' ').trim()
    .replace(/(?<=\S) (bulb|fillet|clove|head|stalk)s?$/, '')
    .replace(/(tomato|potato)es$/, '$1')
    .replace(/ies$/, 'y')
    .replace(/(?<=[a-z]{2}[^su])s$/, '');
}

export function parseIngredient(line: string): Parsed {
  const match = LINE.exec(line);
  let qty: number | null = null;
  let rest = line.trim();
  let u = '';
  if (match) {
    qty = number(match[2] ?? match[1]); // a range buys the upper end
    rest = match[3];
    const word = /^([\p{L}]+)\.?(?=\s|$)/u.exec(rest);
    const known = word && UNITS[word[1].toLocaleLowerCase('en')];
    if (word && known) {
      u = known[0];
      qty *= known[1];
      rest = rest.slice(word[0].length);
    }
  }
  const name = rest.replace(/\([^)]*\)/g, '').split(',')[0].replace(/^\s*of\s+/i, '').replace(/\s+/g, ' ').trim() || line.trim();
  return { qty, unit: u, name, key: nameKey(name) };
}

export function formatAmount(qty: number, u: string): string {
  if (u === 'g' && qty >= 1000) return `${round(qty / 1000)} kg`;
  if (u === 'ml' && qty >= 1000) return `${round(qty / 1000)} l`;
  if (u === 'ml' && qty < 60) return qty >= 15 ? `${round(qty / 15)} tbsp` : `${round(qty / 5)} tsp`;
  return u ? `${round(qty)} ${u}` : String(round(qty));
}
const round = (n: number) => (n >= 20 ? Math.round(n) : Math.round(n * 4) / 4);

// First match wins, so specific entries come before general ones.
const CATALOG: [RegExp, Section, number, boolean?][] = [
  [/\b(salt|black pepper|white pepper|^pepper$|water|salz|pfeffer|wasser)\b|oil\b|öl\b|\bsugar\b|\bzucker\b/u, 'Cupboard', 365, true],
  [/frozen|tiefkühl/u, 'Frozen', 90],
  [/stock|broth|brühe|bouillon|sauce|paste|tinned|canned|dried|powder|vinegar|passata|coconut milk|peanut butter/u, 'Cupboard', 365],
  [/salmon|cod\b|trout|fish|prawn|shrimp|mussel|tuna steak|sea bass|haddock|lachs|fisch|garnele/u, 'Fish', 2],
  [/mince|chicken|pork|beef|lamb|sausage|turkey|duck|steak|hack|hähnchen|hühn|schwein|rind|wurst/u, 'Meat', 3],
  [/bacon|ham\b|speck|schinken|chorizo/u, 'Meat', 10],
  [/spinach|rocket|lettuce|salad|basil|coriander|parsley|dill|mint|chive|mushroom|berr|spinat|petersilie|basilikum|pilz/u, 'Fruit & veg', 4],
  [/potato|onion|garlic|shallot|carrot|squash|pumpkin|ginger|apple|cabbage|beetroot|lemon|lime|kartoffel|zwiebel|knoblauch|karotte|möhre|zitrone/u, 'Fruit & veg', 21],
  [/tomato|pepper|courgette|zucchini|aubergine|broccoli|cauliflower|fennel|leek|cucumber|avocado|celery|bean sprout|pak choi|kale|chilli|banana|orange|tomate|paprika|lauch|gurke|fenchel/u, 'Fruit & veg', 7],
  [/bread|bun|roll\b|wrap|tortilla|pita|brot|brötchen/u, 'Bakery', 4],
  [/pasta|spaghetti|noodle|rice|flour|lentil|chickpea|bean|oat|couscous|quinoa|honey|spice|cumin|paprika|cinnamon|nut|seed|mehl|reis|nudel|linsen/u, 'Cupboard', 365],
  [/egg|eier|\bei\b/u, 'Chilled', 21],
  [/parmesan|cheese|butter|käse/u, 'Chilled', 21],
  [/milk|cream|crème|yogurt|yoghurt|tofu|ricotta|mozzarella|milch|sahne|joghurt|quark/u, 'Chilled', 7],
];

export function foodInfo(key: string): Food {
  const hit = CATALOG.find(([re]) => re.test(key));
  return hit ? { section: hit[1], keepDays: hit[2], staple: !!hit[3] } : { section: 'Other', keepDays: 14, staple: false };
}
