// Drives the app in demo mode through a planning session, using the installed Microsoft Edge.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { build, createServer, preview } from 'vite';

const server = await createServer({ mode: 'demo', server: { port: 5199 } });
await server.listen();
const browser = await chromium.launch({ channel: 'msedge' });
const shots = process.env.SHOTS;
try {
  const context = await browser.newContext({ viewport: { width: 375, height: 812 }, serviceWorkers: 'block' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('dialog', (d) => d.accept());
  const shot = (name) => shots && page.screenshot({ path: `${shots}/${name}.png`, fullPage: true });
  const nav = (name) => page.getByRole('navigation').getByRole('button', { name }).click();
  const dinner = () => page.locator('section').filter({ has: page.getByRole('heading', { name: 'Dinner' }) });
  const days = () => page.locator('button.day');

  await page.goto('http://localhost:5199/');
  await page.getByText('To place: Ironing').waitFor();

  // Cook soup on the first day.
  await days().nth(0).click();
  await dinner().getByRole('button', { name: 'Choose' }).click();
  await dinner().getByRole('button', { name: /Fennel and potato soup/ }).click();
  await page.getByRole('button', { name: /Laundry/ }).click();
  await shot('day');
  await page.getByRole('button', { name: '‹ Week' }).click();

  // Use the spare portions on the third day, then plan fish too late.
  await days().nth(2).click();
  await dinner().getByRole('button', { name: 'Choose' }).click();
  await dinner().getByRole('button', { name: /Leftover Fennel and potato soup/ }).click();
  await page.getByText('Block time').click();
  await page.getByLabel('Reason').fill('Climbing');
  await page.getByRole('button', { name: 'Block', exact: true }).click();
  await page.getByRole('button', { name: '‹ Week' }).click();
  await days().nth(5).click();
  await dinner().getByRole('button', { name: 'Choose' }).click();
  await dinner().getByRole('button', { name: /Lemon salmon/ }).click();
  await dinner().getByText('Fresh ingredients may not keep').waitFor();
  await page.getByRole('button', { name: '‹ Week' }).click();
  await page.getByText('Leftover Fennel and potato soup').waitFor();
  await shot('week');

  // Midweek change: move the fish earlier, which clears the warning.
  await days().nth(5).click();
  await page.getByLabel('Move or swap to').selectOption({ index: 1 });
  await page.getByRole('button', { name: '‹ Week' }).click();
  await days().nth(1).getByText('Lemon salmon').waitFor();
  assert.equal(await page.getByText('Fresh ingredients may not keep').count(), 0);

  // Shopping list: combined quantities, ticks and extras survive a reload.
  await nav('Shop');
  await page.getByText('900 g').waitFor(); // potatoes from both recipes
  await page.getByRole('checkbox', { name: /lemon/ }).check();
  await page.getByRole('textbox', { name: 'Add item' }).fill('Coffee');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.reload();
  assert.equal(await page.getByRole('checkbox', { name: /lemon/ }).isChecked(), true);
  await page.getByText('Coffee').waitFor();
  await shot('shop');

  // Recipes: search with non-Latin text, edit notes, add by pasting.
  await nav('Recipes');
  await page.getByLabel('Search').fill('麻婆');
  await page.getByRole('button', { name: /Mapo tofu/ }).click();
  await page.getByRole('button', { name: 'Edit notes' }).click();
  await page.getByRole('textbox', { name: 'Our notes' }).fill('Less chilli');
  await page.getByRole('button', { name: 'Save' }).click();
  await page.getByText('Less chilli').waitFor();
  await shot('recipe');
  await nav('Recipes');
  await page.getByText('Add a recipe').click();
  await page.getByLabel(/Or paste text/).fill('Toast\nIngredients\n2 slices bread\nMethod\n1. Toast it.');
  await page.getByRole('button', { name: 'Use this text' }).click();
  await page.getByRole('button', { name: 'Save recipe' }).click();
  await page.getByRole('heading', { name: 'Toast' }).waitFor();

  // Settings: a smaller budget produces a warning.
  await nav('Settings');
  await page.getByText(/^Alex.*energy budget/).click();
  await page.getByLabel('Weekly points').first().fill('1');
  await page.getByRole('button', { name: 'Save' }).first().click();
  await shot('settings');
  await nav('Week');
  await page.getByText(/Alex is over for the week/).waitFor();

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  assert.ok(overflow <= 0, `page scrolls sideways by ${overflow}px`);
  assert.deepEqual(errors, []);

  // Installed app without signal: the built app must still open and keep a tick.
  await build({ mode: 'demo', logLevel: 'error', build: { outDir: 'test-results/demo-dist' } });
  const built = await preview({ mode: 'demo', logLevel: 'error', build: { outDir: 'test-results/demo-dist' }, preview: { port: 5198 } });
  try {
    const phone = await browser.newContext({ viewport: { width: 375, height: 812 } });
    const offline = await phone.newPage();
    await offline.goto('http://localhost:5198/');
    await offline.getByText('To place: Ironing').waitFor();
    await offline.evaluate(() => navigator.serviceWorker.ready);
    await phone.setOffline(true);
    await offline.reload();
    await offline.getByText('To place: Ironing').waitFor();
    await offline.getByRole('navigation').getByRole('button', { name: 'Shop' }).click();
    await offline.getByRole('textbox', { name: 'Add item' }).fill('Milk');
    await offline.getByRole('button', { name: 'Add', exact: true }).click();
    await offline.reload();
    await offline.getByText('Milk').waitFor();
  } finally {
    await built.close();
  }
  console.log('Smoke test passed');
} finally {
  await browser.close();
  await server.close();
}
