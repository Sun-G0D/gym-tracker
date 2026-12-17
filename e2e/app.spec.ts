import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name });
const tab = (page: Page, name: string) => page.getByRole('navigation').getByRole('button', { name });
const instructions = readFileSync('src/import/instructions.md', 'utf8');
const example = /```json\s*([\s\S]*?)```/.exec(instructions)![1]!;

async function importText(page: Page, text: string) {
  await tab(page, 'More').click();
  await button(page, 'Import or restore').click();
  await page.getByLabel('Paste the AI’s reply').fill(text);
  await button(page, 'Check it').click();
}

test.beforeEach(async ({ page }) => {
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  await page.goto('/');
  await expect(button(page, /^Upper/)).toBeVisible();
  (page as unknown as { problems: string[] }).problems = problems;
});
test.afterEach(({ page }) => expect((page as unknown as { problems: string[] }).problems).toEqual([]));

test('a full upper workout: plates, drop set, swap, finish', async ({ page }) => {
  await button(page, /^Upper/).click();
  await expect(page.getByRole('heading', { name: 'Smith bench press' })).toBeVisible();

  await button(page, 'Add 25 lb plate to each side').click();
  await button(page, 'Add 10 lb plate to each side').click();
  await expect(page.getByLabel('Total weight')).toHaveText('80 lb');
  await button(page, 'Add 5 lb plate to each side').click();
  await expect(page.getByLabel('Total weight')).toHaveText('90 lb');
  await button(page, 'Remove 5 lb plate').click();
  await expect(page.getByLabel('Total weight')).toHaveText('80 lb');

  await button(page, 'Increase Reps').click();
  await button(page, /^Log set 1/).click();
  await expect(button(page, 'Edit set 1: 80 × 9')).toBeVisible();
  await expect(page.getByRole('timer')).toContainText('0:0');

  // Set 2 starts from set 1, with a drop.
  await button(page, 'Start set 2').click();
  await button(page, 'More details').click();
  await button(page, 'Add drop').click();
  await button(page, /^Log set 2.*80 × 9, 60 × 5/).click();
  await expect(button(page, /Edit set 2: 80 × 9, 60 × 5/)).toBeVisible();

  // Logging in one tap also works, and moves to the next exercise after set 3.
  await button(page, 'Log now').click();
  await expect(page.getByRole('heading', { name: 'Lat pulldown' })).toBeVisible();
  await page.getByLabel('Weight in pounds').fill('92.5');
  await button(page, 'Log now').click();
  await expect(button(page, 'Edit set 1: 92.5 × 8')).toBeVisible();

  // Swap shoulder press for the machine version.
  await button(page, /^Dumbbell shoulder press/).click();
  await button(page, 'Swap').click();
  await page.getByRole('dialog').getByRole('listitem').first().getByRole('button').click();
  await expect(page.getByRole('heading', { name: 'Machine shoulder press' })).toBeVisible();
  await button(page, 'Log now').click();

  await button(page, 'Finish').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Finish' }).click();
  await expect(page.getByText('5 sets')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Machine shoulder press' })).toBeVisible();

  // Next time, the same sets are waiting.
  await tab(page, 'Workout').click();
  await button(page, /^Upper/).click();
  await expect(page.getByText('Last: 80 × 9, failure').first()).toBeVisible();
  await button(page, /^Log set 1.*80 × 9/).click();
  await expect(button(page, 'Edit set 1: 80 × 9')).toContainText('Same');
});

test('nothing is lost when the app is closed mid-set or mid-rest', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-16T18:00:00') });
  await page.goto('/');
  await button(page, /^Upper/).click();
  await button(page, 'Add 45 lb plate to each side').click();
  await button(page, 'Increase Reps').click();
  await page.reload();
  await expect(page.getByLabel('Total weight')).toHaveText('100 lb');
  await expect(page.getByRole('textbox', { name: 'Reps' })).toHaveValue('9');

  await button(page, /^Log set 1/).click();
  await expect(button(page, 'Start set 2')).toBeVisible();
  // Locked for 3 minutes: timers stop, the clock does not.
  await page.clock.fastForward('03:00');
  await expect(page.getByRole('timer')).toContainText('3:00');
  await page.reload();
  await page.clock.fastForward('00:30');
  await expect(page.getByRole('timer')).toContainText(/3:3\d/);
  await button(page, 'Start set 2').click();
  await expect(page.getByText(/Rested 3:3\d/)).toBeVisible();
  await page.reload();
  await expect(page.getByText(/Rested 3:3\d/)).toBeVisible();
});

test('a set survives closing the app in the same instant', async ({ page }) => {
  await button(page, /^Upper/).click();
  await expect(button(page, /^Log set 1/)).toBeVisible();
  for (let n = 1; n <= 2; n++) {
    await page.evaluate(() => {
      [...document.querySelectorAll('button')].find((b) => /^Log (set|now)/.test(b.textContent!))!.click();
      location.reload();
    });
    await expect(button(page, new RegExp(`^Edit set ${n}`))).toBeVisible();
  }
});

test('undo and edit a logged set', async ({ page }) => {
  await button(page, /^Upper/).click();
  await button(page, 'Increase Reps').click();
  await button(page, /^Log set 1/).click();
  await page.reload();
  await button(page, 'Undo set').click();
  await expect(button(page, /^Log set 1.*10 × 9/)).toBeVisible();
  await button(page, /^Log set 1/).click();
  await button(page, /^Edit set 1/).click();
  const sheet = page.getByRole('dialog');
  await sheet.getByRole('textbox', { name: 'Reps' }).fill('7.5');
  await sheet.getByRole('button', { name: 'Save set' }).click();
  await expect(button(page, 'Edit set 1: 10 × 7.5')).toBeVisible();
  await button(page, /^Edit set 1/).click();
  await sheet.getByRole('button', { name: 'Delete set' }).click();
  await button(page, 'Undo').click();
  await expect(button(page, 'Edit set 1: 10 × 7.5')).toBeVisible();
});

test('lower is chosen once, then loads by itself', async ({ page }) => {
  await button(page, /^Lower/).click();
  const sheet = page.getByRole('dialog');
  await sheet.getByRole('button', { name: /^Leg press/ }).click();
  await sheet.getByLabel('Search exercises').fill('Sissy squat');
  await sheet.getByRole('button', { name: 'Machine', exact: true }).click();
  await sheet.getByRole('button', { name: 'Save and start (2)' }).click();
  await expect(page.getByRole('heading', { name: 'Leg press' })).toBeVisible();
  await button(page, 'Finish').click();
  await sheet.getByRole('button', { name: 'Delete workout' }).click();
  await button(page, /^Lower/).click();
  await expect(page.getByRole('heading', { name: 'Leg press' })).toBeVisible();
  await expect(button(page, /^Sissy squat/)).toBeVisible();
});

test('import explains errors, then saves once', async ({ page }) => {
  await importText(page, example.replace('"reps": 3, ', ''));
  await expect(page.getByRole('alert')).toContainText('Session D3, Smith bench press, set 1: "reps" is missing');
  await page.getByLabel('Paste the AI’s reply').fill(`Here it is:\n\`\`\`json\n${example}\n\`\`\``);
  await button(page, 'Check it').click();
  await button(page, 'Save 1 workout').click();
  await expect(button(page, /Upper D3/)).toBeVisible();
  await importText(page, example);
  await expect(button(page, 'Nothing new to save')).toBeDisabled();
});

test('backup, wipe and restore', async ({ page, browser }) => {
  await importText(page, example);
  await button(page, 'Save 1 workout').click();
  await tab(page, 'More').click();
  const download = page.waitForEvent('download');
  await button(page, 'Save a backup').click();
  const path = await (await download).path();

  const other = await browser.newContext({ baseURL: 'http://localhost:4173' });
  const fresh = await other.newPage();
  await fresh.goto('/');
  await tab(fresh, 'More').click();
  await button(fresh, 'Import or restore').click();
  await fresh.locator('input[type=file]').setInputFiles(path);
  await button(fresh, 'Restore').click();
  await expect(button(fresh, /Upper D3/)).toBeVisible();
  await other.close();
});

test('changing the bar updates past workouts', async ({ page }) => {
  await importText(page, example);
  await button(page, 'Save 1 workout').click();
  await tab(page, 'More').click();
  await button(page, /^Smith bench press/).click();
  await page.getByRole('textbox', { name: 'Bar weight' }).fill('20');
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
  await tab(page, 'History').click();
  await button(page, /Upper D3/).click();
  await expect(button(page, 'Edit set 1: 80 × 3, 70 × 3')).toBeVisible();
});

test('opens and logs with no signal', async ({ page, context }) => {
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await page.reload();
  await context.setOffline(true);
  await page.reload();
  await button(page, /^Upper/).click();
  await button(page, /^Log set 1/).click();
  await page.reload();
  await expect(button(page, /^Edit set 1/)).toBeVisible();
});

test('weight and reps stay on screen together on set 3', async ({ page }) => {
  // An iPhone 15 without its status bar and home indicator areas.
  await page.setViewportSize({ width: 393, height: 759 });
  await button(page, /^Upper/).click();
  await button(page, 'Add 45 lb plate to each side').click();
  await button(page, /^Log set 1/).click();
  await button(page, 'Log now').click();
  const reps = (await page.getByRole('group', { name: 'Reps' }).boundingBox())!;
  const dock = (await page.locator('.dock').boundingBox())!;
  expect(reps.y + reps.height).toBeLessThanOrEqual(dock.y);
});

test('every control is big enough to hit', async ({ page }) => {
  const small = () =>
    page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>('button, input, select')]
        .filter((e) => e.getClientRects().length && !e.closest('.sleeve'))
        .map((e) => ({ text: e.textContent || e.getAttribute('aria-label'), h: e.offsetHeight, w: e.offsetWidth, font: parseFloat(getComputedStyle(e).fontSize), input: e.matches('input, select') }))
        .filter((e) => e.h < 48 || e.w < 44 || (e.input && e.font < 16)),
    );
  const wide = () => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  for (const name of ['Progress', 'History', 'More', 'Workout']) {
    await tab(page, name).click();
    expect(await small(), name).toEqual([]);
    expect(await wide(), name).toBeLessThanOrEqual(0);
  }
  await button(page, /^Upper/).click();
  await button(page, 'Add 2.5 lb plate to each side').click();
  await button(page, 'More details').click();
  expect(await small()).toEqual([]);
  expect(await wide()).toBeLessThanOrEqual(0);
});
