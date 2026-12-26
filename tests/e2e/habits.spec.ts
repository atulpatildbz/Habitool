import { expect, test, type Page } from "@playwright/test";
import { button, day, daysAgo, press } from "./helpers";

function todayLabel() {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date());
}

async function gotoApp(page: Page) {
  await page.route("https://unpkg.com/lucide-static@latest/tags.json", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: "{}",
    })
  );

  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Habit Tracker" })).toBeVisible();
}

async function createHabit(page: Page, name: string, options?: { target?: number; streakGoal?: number }) {
  await page.getByRole("button", { name: "Add habit" }).click();
  await expect(page.getByText("Add New Habit")).toBeVisible();

  await page.getByPlaceholder("Name your habit...").fill(name);

  if (options?.target || options?.streakGoal) {
    await page.getByRole("button", { name: "Advanced" }).click();

    if (options.target) {
      await page.locator('label:has-text("Daily Target") input').fill(String(options.target));
    }

    if (options.streakGoal) {
      await page.locator('label:has-text("Streak Goal") input').fill(String(options.streakGoal));
    }
  }

  await page.getByRole("button", { name: "Create Habit" }).click();
  await expect(page.getByRole("heading", { name })).toBeVisible();
}

// Edit and Delete live behind a per-habit "More options" popover menu.
async function openMoreMenu(page: Page, name: string) {
  await page.getByRole("button", { name: `More options for ${name}` }).click();
}

test("creates, updates, and deletes a habit in local mode", async ({ page }) => {
  await gotoApp(page);

  await expect(page.getByText("No habits yet. Add one above to get started!")).toBeVisible();

  await createHabit(page, "Read 20 minutes");

  await page.getByRole("button", { name: "Toggle Read 20 minutes for today" }).click();
  await expect(page.locator(`button[title="${todayLabel()}: 1 / 1"]`)).toBeVisible();

  await openMoreMenu(page, "Read 20 minutes");
  await page.getByRole("button", { name: "Edit" }).click();
  await expect(page.getByText("Edit Habit")).toBeVisible();
  await page.getByPlaceholder("Name your habit...").fill("Read 30 minutes");
  await page.getByRole("button", { name: "Save Changes" }).click();

  await expect(page.getByRole("heading", { name: "Read 30 minutes" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Read 20 minutes" })).toHaveCount(0);

  await openMoreMenu(page, "Read 30 minutes");
  await page.getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText("No habits yet. Add one above to get started!")).toBeVisible();
});

test("persists local habit progress after reload", async ({ page }) => {
  await gotoApp(page);

  await createHabit(page, "Walk");
  await page.getByRole("button", { name: "Toggle Walk for today" }).click();
  await expect(page.locator(`button[title="${todayLabel()}: 1 / 1"]`)).toBeVisible();

  await page.reload();

  await expect(page.getByRole("heading", { name: "Walk" })).toBeVisible();
  await expect(page.locator(`button[title="${todayLabel()}: 1 / 1"]`)).toBeVisible();
});

test("supports target-based habits and opens calendar details", async ({ page }) => {
  await gotoApp(page);

  await createHabit(page, "Workout", { target: 2, streakGoal: 5 });

  const progressInput = page.getByLabel("Workout progress for today");
  // A fresh target habit renders an empty input with a "0" placeholder.
  await expect(progressInput).toHaveValue("");
  await progressInput.fill("2");
  await expect(page.locator(`button[title="${todayLabel()}: 2 / 2"]`)).toBeVisible();

  await page.getByRole("heading", { name: "Workout" }).click();
  const dialog = page.getByRole("dialog", { name: "Track Workout" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText("Su", { exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
});

test("shows streak and consistency stats in the detail dialog", async ({ page }) => {
  await gotoApp(page);

  await createHabit(page, "Stretch");
  await page.getByRole("button", { name: "Toggle Stretch for today" }).click();
  await expect(page.locator(`button[title="${todayLabel()}: 1 / 1"]`)).toBeVisible();

  await page.getByRole("heading", { name: "Stretch" }).click();
  const dialog = page.getByRole("dialog", { name: "Track Stretch" });
  await expect(dialog).toBeVisible();

  await expect(dialog.getByText("Current streak")).toBeVisible();
  await expect(dialog.getByText("Longest streak")).toBeVisible();
  await expect(dialog.getByText("Total days")).toBeVisible();
  await expect(dialog.getByText("All-time consistency")).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
});

test("toggles between year and recent-day graph views", async ({ page }) => {
  await gotoApp(page);

  await createHabit(page, "Meditate");

  const viewButton = page.getByRole("button", { name: "Open view options" });
  await expect(viewButton).toContainText("Year View");

  await viewButton.click();
  await page.getByRole("button", { name: "Last X Days" }).click();
  await expect(viewButton).toContainText("Last 5 days");

  // The day-window buttons (2-7) live in the same open popover.
  await page.getByRole("button", { name: "3", exact: true }).click();
  await expect(viewButton).toContainText("Last 3 days");

  await page.keyboard.press("Escape");

  await viewButton.click();
  await page.getByRole("button", { name: "Year", exact: true }).click();
  await expect(viewButton).toContainText("Year View");
});

test("blocks the page behind an open dialog even where the overlay doesn't reach", async ({ page, isMobile }) => {
  test.skip(isMobile, "a phone's dialog covers the controls this clicks through to");
  await gotoApp(page);
  await createHabit(page, "Journal");

  const toggle = await page.getByRole("button", { name: "Toggle Journal for today" }).boundingBox();
  const viewOptions = await page.getByRole("button", { name: "Open view options" }).boundingBox();
  await page.addStyleTag({ content: ".fixed.inset-0 { display: none !important; }" });

  for (const box of [toggle!, viewOptions!]) {
    await page.getByRole("heading", { name: "Journal" }).click();
    const dialog = page.getByRole("dialog", { name: "Track Journal" });
    await expect(dialog).toBeVisible();

    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await expect(dialog).toHaveCount(0);
  }

  await expect(page.locator(`button[title="${todayLabel()}: 0 / 1"]`)).toBeVisible();
  await expect(page.getByRole("button", { name: "Last X Days" })).toHaveCount(0);
});

test("shows Inter without contacting a font service", async ({ page }) => {
  const fontServiceRequests: string[] = [];
  page.on("request", (request) => {
    if (/fonts\.(googleapis|gstatic)\.com/.test(request.url())) fontServiceRequests.push(request.url());
  });
  await gotoApp(page);
  await createHabit(page, "Читать");

  // One face per script: basic Latin for the UI, Cyrillic for the habit name.
  const loadedFaces = () =>
    page.evaluate(() => [...document.fonts].filter((face) => face.status === "loaded").map((face) => face.unicodeRange.toUpperCase()));
  await expect.poll(loadedFaces).toEqual([
    expect.stringContaining("U+400-45F"),
    expect.stringContaining("U+0-FF"),
  ]);
  expect(fontServiceRequests).toEqual([]);
});

test("fills in and clears a past day on the year graph", async ({ page }) => {
  await gotoApp(page);
  await createHabit(page, "Read");
  const past = daysAgo(10);

  await press(day(page, past, "0 / 1"));
  await expect(day(page, past, "1 / 1")).toHaveCount(1);
  await expect(day(page, new Date(), "0 / 1")).toHaveCount(1);
  await page.reload();
  await press(day(page, past, "1 / 1"));
  await expect(day(page, past, "0 / 1")).toHaveCount(1);
});

test("fills in yesterday on the recent-days graph, and keeps that view after a reload", async ({ page }) => {
  await gotoApp(page);
  await createHabit(page, "Read");
  await press(button(page, "Open view options"));
  await press(button(page, "2"));
  await page.keyboard.press("Escape");

  await press(day(page, daysAgo(1), "0 / 1"));
  await expect(day(page, daysAgo(1), "1 / 1")).toHaveCount(1);

  await page.reload();
  await expect(button(page, "Open view options")).toContainText("Last 2 days");
  await expect(day(page, daysAgo(1), "1 / 1")).toHaveCount(1);
  await expect(day(page, daysAgo(2), "0 / 1")).toHaveCount(0);
});

test("ticks and unticks today", async ({ page }) => {
  await gotoApp(page);
  await createHabit(page, "Read");
  const tick = button(page, "Toggle Read for today");

  await press(tick);
  await expect(day(page, new Date(), "1 / 1")).toHaveCount(1);
  await press(tick);
  await expect(day(page, new Date(), "0 / 1")).toHaveCount(1);
});

test("the calendar edits a day in an earlier month", async ({ page }) => {
  await gotoApp(page);
  await createHabit(page, "Water", { target: 8 });
  const now = new Date();
  const past = new Date(now.getFullYear(), now.getMonth() - 1, 15);

  await press(page.getByRole("heading", { name: "Water" }));
  const dialog = page.getByRole("dialog", { name: "Track Water" });
  const thisMonth = new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric" });
  await press(dialog.getByRole("heading", { name: thisMonth.format(now) }).locator("..").getByRole("button").first());
  await expect(dialog.getByRole("heading", { name: thisMonth.format(past) })).toBeVisible();
  await press(button(dialog, "15"));
  await dialog.getByRole("spinbutton").fill("5");
  await press(button(dialog, "Close"));
  await expect(dialog).toHaveCount(0);

  await expect(day(page, past, "5 / 8")).toHaveCount(1);
  await page.reload();
  await expect(day(page, past, "5 / 8")).toHaveCount(1);
});

test("a new habit needs a name, and reopening it shows what was chosen", async ({ page }) => {
  await gotoApp(page);
  await press(button(page, "Add habit"));
  await page.getByPlaceholder("Name your habit...").fill("   ");
  await expect(button(page, "Create Habit")).toBeDisabled();

  await page.getByPlaceholder("Name your habit...").fill("  Guitar ");
  await page.getByPlaceholder("Search icons...").fill("guitar");
  await press(button(page, "Guitar"));
  await press(button(page, "Advanced"));
  await page.getByLabel("Streak Goal").fill("30");
  await press(button(page, "Create Habit"));
  await expect(page.getByRole("heading", { name: "Guitar", exact: true })).toBeVisible();
  await expect(page.getByText("0 / 30")).toBeVisible();

  await press(button(page, "More options for Guitar"));
  await press(button(page, "Edit"));
  await expect(page.getByPlaceholder("Name your habit...")).toHaveValue("Guitar");
  await expect(page.getByLabel("Streak Goal")).toHaveValue("30");
  await press(button(page, "Close"));
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("counts a streak across days", async ({ page }) => {
  await gotoApp(page);
  await createHabit(page, "Read", { streakGoal: 9 });
  for (const days of [0, 1, 2, 4]) await press(day(page, daysAgo(days), "0 / 1"));
  await expect(page.getByText("3 / 9")).toBeVisible();
});

test("the whole habit form is reachable on a very small phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 480 });
  await gotoApp(page);
  await press(button(page, "Add habit"));
  await page.getByPlaceholder("Name your habit...").fill("Read");
  await press(button(page, "Advanced"));
  await page.getByLabel("Daily Target").fill("2");
  await press(button(page, "Close"));
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await press(button(page, "Add habit"));
  await page.getByPlaceholder("Name your habit...").fill("Read");
  await press(button(page, "Advanced"));
  await press(button(page, "Create Habit"));
  await expect(page.getByRole("heading", { name: "Read" })).toBeVisible();
});
