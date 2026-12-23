import type { Recipe } from './types.ts';

export const blankRecipe = (): Recipe => ({
  title: '', servings: 4, cookPortions: 4, eatPortions: 2, effort: 3, effortBy: {}, leftoverDays: 3,
  tags: [], ingredients: [], steps: [], notes: '',
});

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', frac12: '½', frac14: '¼', frac34: '¾', deg: '°', auml: 'ä', ouml: 'ö', uuml: 'ü', Auml: 'Ä', Ouml: 'Ö', Uuml: 'Ü', szlig: 'ß', eacute: 'é', egrave: 'è' };

/** Plain text from a fragment of page markup. */
export function clean(value: unknown): string {
  return String(value ?? '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&(#x?[0-9a-f]+|\w+);/gi, (all, e: string) => {
      if (e[0] !== '#') return ENTITIES[e] ?? all;
      const code = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1));
      return code <= 0x10ffff ? String.fromCodePoint(code) : all;
    })
    .replace(/\s+/g, ' ').trim();
}

type Node = Record<string, unknown>;

function findRecipe(node: unknown, depth = 0): Node | null {
  if (!node || typeof node !== 'object' || depth > 6) return null;
  if (Array.isArray(node)) {
    for (const child of node) { const hit = findRecipe(child, depth + 1); if (hit) return hit; }
    return null;
  }
  const obj = node as Node;
  if ([obj['@type']].flat().includes('Recipe')) return obj;
  return findRecipe(obj['@graph'], depth + 1) ?? findRecipe(obj.mainEntity, depth + 1);
}

function steps(value: unknown): string[] {
  if (typeof value === 'string') return value.split(/\n+|<\/p>|<br\s*\/?>|<\/li>/i).map(clean).filter(Boolean);
  if (Array.isArray(value)) return value.flatMap(steps);
  if (value && typeof value === 'object') {
    const v = value as Node;
    if (v.itemListElement) return [...(v.name ? [`${clean(v.name)}:`] : []), ...steps(v.itemListElement)];
    return steps(v.text ?? v.name ?? '');
  }
  return [];
}

export function minutes(duration: unknown): number | undefined {
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:\d+S)?)?$/i.exec(String(duration ?? ''));
  if (!m) return undefined;
  return Number(m[1] ?? 0) * 1440 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0) || undefined;
}

/** Reads schema.org Recipe data from a page's JSON-LD blocks. */
export function recipeFromJsonLd(blocks: string[], sourceUrl: string): Recipe | null {
  for (const block of blocks) {
    let data: unknown;
    try { data = JSON.parse(block.trim()); } catch { continue; }
    const node = findRecipe(data);
    if (!node) continue;
    const servings = Number(/\d+/.exec(String([node.recipeYield].flat()[0] ?? ''))?.[0]) || 4;
    return {
      ...blankRecipe(),
      title: clean(node.name),
      sourceUrl,
      servings,
      cookPortions: servings,
      eatPortions: Math.min(2, servings),
      minutes: minutes(node.totalTime) ?? minutes(node.cookTime),
      ingredients: [node.recipeIngredient ?? node.ingredients ?? []].flat().map(clean).filter(Boolean),
      steps: steps(node.recipeInstructions),
    };
  }
  return null;
}

/** Splits pasted text into title, ingredients and method using headings. */
export function recipeFromText(text: string): Recipe {
  const recipe = blankRecipe();
  let part: 'title' | 'ingredients' | 'steps' = 'title';
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    if (/^(ingredients|zutaten)\s*:?$/i.test(line)) part = 'ingredients';
    else if (/^(method|instructions|directions|preparation|steps|zubereitung)\s*:?$/i.test(line)) part = 'steps';
    else if (part === 'title') { if (!recipe.title) recipe.title = line; else recipe.ingredients.push(line); }
    else if (part === 'ingredients') recipe.ingredients.push(line.replace(/^[-•*]\s*/, ''));
    else recipe.steps.push(line.replace(/^\d+[.)]\s*/, ''));
  }
  return recipe;
}
