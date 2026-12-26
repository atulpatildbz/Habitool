import { test, type Locator, type Page } from "@playwright/test";

/** A finger on phones, a mouse elsewhere. */
export const press = (target: Locator) => (test.info().project.use.hasTouch ? target.tap() : target.click());

export const button = (scope: Page | Locator, name: string) => scope.getByRole("button", { name, exact: true });

/** A day on a graph, by what it says when you hover it, such as "Dec 26, 2026: 1 / 1". */
export const day = (page: Page, date: Date, progress: string) =>
  page.locator(`button[title="${dayLabel(date)}: ${progress}"]`);

export const dayLabel = (date: Date) =>
  new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" }).format(date);

export function daysAgo(days: number) {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return date;
}
