import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.route('https://unpkg.com/lucide-static@latest/tags.json', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  await page.goto('/');
});

test('keeps habits default and preserves habit UI while switching surfaces', async ({ page }) => {
  await expect(page.getByRole('heading', { name: 'Habit Tracker' })).toBeVisible();
  await page.getByRole('button', { name: 'Workout', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Workout', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Habits', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Habit Tracker' })).toBeVisible();
});

test('selects an initial day, logs a set, switches paths, and persists on reload', async ({ page }) => {
  await page.getByRole('button', { name: 'Workout', exact: true }).click();
  await page.getByRole('button', { name: /Upper A · chest \+ back/ }).click();
  await page.getByRole('button', { name: 'Full', exact: true }).click();
  const reps = page.getByLabel('DB bench press set 1 reps');
  await reps.fill('8');
  await page.getByLabel('DB bench press set 1 load').fill('20');
  await page.getByRole('button', { name: '20 min', exact: true }).click();
  await expect(reps).toHaveValue('8');
  await page.reload();
  await page.getByRole('button', { name: 'Workout', exact: true }).click();
  await expect(page.getByLabel('DB bench press set 1 reps')).toHaveValue('8');
});

test('finish resolves expected work and advances only once', async ({ page }) => {
  await page.getByRole('button', { name: 'Workout', exact: true }).click();
  await page.getByRole('button', { name: /Upper A · chest \+ back/ }).click();
  await page.getByRole('button', { name: 'Snacks-only', exact: true }).click();
  await page.getByRole('button', { name: 'Finish day' }).click();
  await expect(page.getByText('Resolve required work before finishing.')).toBeVisible();
  const skips = page.getByRole('dialog').getByRole('button', { name: 'Skip', exact: true });
  while (await skips.count()) await skips.first().click();
  await page.getByRole('button', { name: 'Confirm finish' }).click();
  await expect(page.getByText(/Next in your sequence/)).toBeVisible();
  await expect(page.getByText('Lower A · squat emphasis')).toBeVisible();
  await expect(page.getByText('The next plan day opens tomorrow')).toHaveCount(0);
});
