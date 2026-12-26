import { expect, test, type Page } from "@playwright/test";
import { FakeBackend } from "./fakeBackend";
import { button, press } from "./helpers";

test.use({ baseURL: "http://127.0.0.1:3001", colorScheme: "light" });

async function openApp(page: Page, backend: FakeBackend) {
  await backend.signIn(page);
  await page.goto("/");
  await expect(button(page, "Account menu")).toBeVisible();
}

async function openSettings(page: Page) {
  await press(button(page, "Account menu"));
  await press(button(page, "Settings"));
  const settings = page.getByRole("dialog", { name: "Settings" });
  await expect(settings).toBeVisible();
  return settings;
}

/** Text is dark on a light page and light on a dark one. */
const looksDark = (page: Page) =>
  page.getByRole("heading", { name: "Habit Tracker", includeHidden: true }).evaluate((heading) => {
    const canvas = document.createElement("canvas").getContext("2d")!;
    canvas.fillStyle = getComputedStyle(heading).color;
    canvas.fillRect(0, 0, 1, 1);
    return canvas.getImageData(0, 0, 1, 1).data[0] > 128;
  });

test("Settings changes the theme and remembers it", async ({ page }) => {
  await openApp(page, new FakeBackend());
  expect(await looksDark(page)).toBe(false);

  await press(button(await openSettings(page), "Dark"));
  await expect.poll(() => looksDark(page)).toBe(true);

  await page.reload();
  await expect(button(page, "Account menu")).toBeVisible();
  expect(await looksDark(page)).toBe(true);
  await expect(button(await openSettings(page), "Dark")).toHaveAttribute("aria-pressed", "true");
});

test("the Light theme wins over a dark phone, and System follows it", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await openApp(page, new FakeBackend());
  expect(await looksDark(page)).toBe(true);

  const settings = await openSettings(page);
  await press(button(settings, "Light"));
  await expect.poll(() => looksDark(page)).toBe(false);

  await press(button(settings, "System"));
  await expect.poll(() => looksDark(page)).toBe(true);
  await page.emulateMedia({ colorScheme: "light" });
  await expect.poll(() => looksDark(page)).toBe(false);
});

test("Settings changes the graph view and remembers it", async ({ page }) => {
  const backend = new FakeBackend();
  backend.addHabit("Read");
  await openApp(page, backend);

  await press(button(await openSettings(page), "3"));
  await press(button(page, "Close"));
  await expect(button(page, "Open view options")).toContainText("Last 3 days");
  await expect(page.locator('button[title$=": 0 / 1"]')).toHaveCount(3);

  await page.reload();
  await expect(page.locator('button[title$=": 0 / 1"]')).toHaveCount(3);
});

test("closing Settings by pressing outside doesn't press what is behind it", async ({ page }) => {
  const backend = new FakeBackend();
  backend.addHabit("Read");
  await openApp(page, backend);
  const tick = button(page, "Toggle Read for today");
  const box = (await tick.boundingBox())!;
  const at = [box.x + box.width / 2, box.y + box.height / 2] as const;

  const settings = await openSettings(page);
  if (test.info().project.use.hasTouch) await page.touchscreen.tap(...at);
  else await page.mouse.click(...at);
  await expect(settings).toBeHidden();
  await expect(page.locator('button[title$=": 1 / 1"]')).toHaveCount(0);

  await press(tick);
  await expect(page.locator('button[title$=": 1 / 1"]')).toHaveCount(1);
});

test("every setting is reachable on a very small phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 480 });
  await openApp(page, new FakeBackend());
  const settings = await openSettings(page);
  for (const name of ["System", "Light", "Dark", "Year", "Last X Days", "2", "7", "Close"]) {
    await expect(button(settings, name)).toBeInViewport({ ratio: 0.99 });
  }
});

test("a tick is saved and shows up on another device", async ({ page, browser }) => {
  const backend = new FakeBackend();
  backend.addHabit("Read");
  await openApp(page, backend);
  const otherContext = await browser.newContext();
  const other = await otherContext.newPage();
  await openApp(other, backend);
  await expect(other.locator('button[title$=": 0 / 1"]').first()).toBeVisible();

  await press(button(page, "Toggle Read for today"));
  await expect(page.locator('button[title$=": 1 / 1"]')).toHaveCount(1);
  await expect(other.locator('button[title$=": 1 / 1"]')).toHaveCount(1);

  await page.reload();
  await expect(page.locator('button[title$=": 1 / 1"]')).toHaveCount(1);
  await otherContext.close();
});

test("an amount typed just before a reload is kept", async ({ page }) => {
  const backend = new FakeBackend();
  backend.addHabit("Water", { target: 8 });
  await openApp(page, backend);
  const amount = page.getByLabel("Water progress for today");

  await amount.fill("3");
  await page.reload();
  await expect.poll(() => backend.savedAmounts()).toEqual([3]);
  await expect(amount).toHaveValue("3");

  // Clearing an amount is a change too.
  await amount.fill("0");
  await page.reload();
  await expect.poll(() => backend.savedAmounts()).toEqual([]);
});

test("an amount typed while offline is sent the next time the app opens", async ({ page }) => {
  const backend = new FakeBackend();
  backend.addHabit("Water", { target: 8 });
  await openApp(page, backend);

  backend.offline = true;
  await page.getByLabel("Water progress for today").fill("5");
  await page.waitForTimeout(600); // Long enough to be sent, and lost on the way.
  // The browser may ask before leaving with unsent changes.
  page.on("dialog", (dialog) => dialog.accept());
  await page.reload();
  backend.offline = false;
  await page.reload();
  await expect.poll(() => backend.savedAmounts()).toEqual([5]);
});

test("a kept amount is sent once and doesn't undo later changes", async ({ page, browser }) => {
  const backend = new FakeBackend();
  backend.addHabit("Water", { target: 8 });
  await openApp(page, backend);
  await page.getByLabel("Water progress for today").fill("3");
  await expect.poll(() => backend.savedAmounts()).toEqual([3]);

  const otherContext = await browser.newContext();
  const other = await otherContext.newPage();
  await openApp(other, backend);
  await other.getByLabel("Water progress for today").fill("6");
  await expect(page.getByLabel("Water progress for today")).toHaveValue("6");
  await otherContext.close();

  await page.reload();
  await expect(button(page, "Account menu")).toBeVisible();
  await page.waitForTimeout(800); // Longer than a kept amount takes to be sent.
  expect(backend.savedAmounts()).toEqual([6]);
});

test("an amount typed before the app has connected is kept if it closes", async ({ page }) => {
  const backend = new FakeBackend();
  backend.addHabit("Water", { target: 8 });
  await openApp(page, backend);
  const amount = page.getByLabel("Water progress for today");
  await expect(amount).toBeVisible();

  backend.unreachable = true;
  await page.reload();
  await amount.fill("4");
  await page.reload();
  await expect(amount).toHaveValue("4");
  expect(backend.savedAmounts()).toEqual([]);

  backend.unreachable = false;
  await page.reload();
  await expect.poll(() => backend.savedAmounts()).toEqual([4]);
});

test("logging out discards an amount that was never sent", async ({ page }) => {
  const backend = new FakeBackend();
  backend.addHabit("Water", { target: 8 });
  await openApp(page, backend);
  backend.offline = true;
  await page.getByLabel("Water progress for today").fill("5");
  await press(button(page, "Account menu"));
  await press(button(page, "Log out"));
  await expect(button(page, "Sign in with Google")).toBeVisible();
  backend.offline = false;

  page.on("dialog", (dialog) => dialog.accept());
  await page.evaluate(() => sessionStorage.clear()); // Lets the next load sign in again.
  await page.reload();
  await expect(button(page, "Account menu")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Water" })).toBeVisible();
  await page.waitForTimeout(800);
  expect(backend.savedAmounts()).toEqual([]);
});

test("ticking a day right after typing an amount wins over the amount", async ({ page }) => {
  const backend = new FakeBackend();
  backend.addHabit("Water", { target: 8 });
  await openApp(page, backend);
  await page.getByLabel("Water progress for today").fill("3");
  await press(button(page, "Mark Water complete for today"));
  await page.reload();
  await expect(button(page, "Account menu")).toBeVisible();
  await page.waitForTimeout(800);
  expect(backend.savedAmounts()).toEqual([8]);
});

test("adds, edits and deletes a synced habit", async ({ page }) => {
  const backend = new FakeBackend();
  await openApp(page, backend);

  await press(button(page, "Add habit"));
  await page.getByPlaceholder("Name your habit...").fill("Water");
  await press(button(page, "Advanced"));
  await page.getByLabel("Daily Target").fill("8");
  await press(button(page, "Create Habit"));
  await page.getByLabel("Water progress for today").fill("3");
  await expect(page.locator('button[title$=": 3 / 8"]')).toHaveCount(1);
  await expect.poll(() => backend.savedAmounts()).toEqual([3]);

  await press(button(page, "More options for Water"));
  await press(button(page, "Edit"));
  await page.getByPlaceholder("Name your habit...").fill("Drink water");
  await press(button(page, "Save Changes"));
  await expect(page.getByRole("heading", { name: "Drink water" })).toBeVisible();

  await page.reload();
  await expect(page.getByLabel("Drink water progress for today")).toHaveValue("3");

  await press(button(page, "More options for Drink water"));
  await press(button(page, "Delete"));
  await expect(page.getByText("No habits yet.")).toBeVisible();
  await page.reload();
  await expect(button(page, "Account menu")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Drink water" })).toHaveCount(0);
});

test("logging out returns to the signed-out app and stays there", async ({ page }) => {
  const backend = new FakeBackend();
  backend.addHabit("Read");
  await openApp(page, backend);
  await expect(page.getByRole("heading", { name: "Read" })).toBeVisible();

  await press(button(page, "Account menu"));
  await press(button(page, "Log out"));
  await expect(button(page, "Sign in with Google")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Read" })).toHaveCount(0);

  await page.reload();
  await expect(button(page, "Sign in with Google")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Read" })).toHaveCount(0);
});

test("damaged saved settings fall back to the defaults", async ({ page }) => {
  for (const saved of ["{not json", "null", '{"theme":"sepia","graphViewMode":7,"recentDays":400}']) {
    await page.addInitScript((value) => localStorage.setItem("habitool:settings:v1", value), saved);
    await openApp(page, new FakeBackend());
    const settings = await openSettings(page);
    await expect(button(settings, "System")).toHaveAttribute("aria-pressed", "true");
    await expect(button(settings, "Year")).toHaveAttribute("aria-pressed", "true");
  }
});
