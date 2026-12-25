import { expect, type Page, test } from "@playwright/test";
import { guess, nameOf, openGame, pack, solve, watchGame } from "./helpers";

async function win(page: Page, game: Awaited<ReturnType<typeof openGame>>, lang: string) {
  for (const id of solve(game.start, game.end, game.blocked, game.map)) {
    await guess(page, nameOf(id, lang, game.map));
  }
  await expect(page.getByTestId("result")).toBeVisible();
}

test("practice follows its settings and starts again", async ({ page }) => {
  const games = watchGame(page);
  await page.goto("/en/practice");
  await page.getByRole("combobox", { name: "One continent only", exact: true }).selectOption("africa");
  await page.getByRole("combobox", { name: "Start", exact: true }).selectOption({ label: "Egypt" });
  await page.getByRole("combobox", { name: "Don't go through", exact: true }).selectOption({ label: "Sudan" });
  await page.getByText("Unlimited").click();
  await page.getByRole("button", { name: "Start playing" }).click();
  await expect(page.getByTestId("route")).toContainText("Egypt to");
  await expect(page.getByTestId("counter")).toHaveText("Guesses: 0");
  await expect.poll(() => games.length).toBe(1);
  await win(page, games[0] as (typeof games)[0], "en");
  await page.getByRole("button", { name: "Play again" }).click();
  await expect.poll(() => new Set(games.map((g) => g.id)).size).toBe(2);
  await page.getByRole("button", { name: "Change the settings" }).click();
  await expect(page.getByRole("combobox", { name: "One continent only", exact: true })).toHaveValue("africa");
});

test("practice says so when no route fits", async ({ page }) => {
  await page.goto("/en/practice");
  await page.getByRole("combobox", { name: "Start", exact: true }).selectOption({ label: "Portugal" });
  await page.getByRole("combobox", { name: "End", exact: true }).selectOption({ label: "France" });
  await page.getByRole("combobox", { name: "Don't go through", exact: true }).selectOption({ label: "Spain" });
  await page.getByRole("button", { name: "Start playing" }).click();
  await expect(page.getByText("No land route fits those settings")).toBeVisible();
});

test("a past daily shows up on the calendar", async ({ page }) => {
  const game = await openGame(page, "/ar/archive/world/2026-12-04");
  await win(page, game, "ar");
  await page.getByRole("link", { name: "رحلة أخرى من الأرشيف" }).click();
  await page.goto("/ar/archive?month=2026-12");
  const days = page.getByTestId("calendar");
  await expect(days.locator('[data-result="perfect"]')).toHaveCount(1);
  await expect(days.locator('[data-result="perfect"]')).toHaveAttribute("href", /2026-12-04$/);
  await page.getByRole("button", { name: "رحلة سابقة عشوائية" }).click();
  await expect(page).toHaveURL(/\/ar\/archive\/world\/2026-12-\d\d$/);
  await page.goto("/ar/stats");
  // Archive games don't count in the daily stats.
  await expect(page.getByTestId("no-stats")).toBeVisible();
});

test("the weekly challenge shows its rule and has its own stats", async ({ page }) => {
  const game = await openGame(page, "/en/weekly");
  await expect(page.getByTestId("rule")).toBeVisible();
  await guess(page, nameOf(game.blocked[0] as string, "en"));
  await expect(page.getByTestId("problem")).toContainText("isn't allowed");
  await win(page, game, "en");
  await expect(page.getByText("The world this week")).toBeVisible();
  await page.goto("/en/stats");
  await page.getByRole("button", { name: "Weekly Challenge" }).click();
  await expect(page.getByTestId("played")).toHaveText("1");
});

test("a late answer never replaces a newer one", async ({ page }) => {
  await win(page, await openGame(page, "/en/weekly"), "en");
  await expect(page.getByText("The world this week")).toBeVisible();
  // The daily stats, asked for first, arrive last.
  await page.route("**/api/stats?map=world", async (route) => {
    const answer = await route.fetch();
    await page.waitForTimeout(1200);
    await route.fulfill({ response: answer });
  });
  const late = page.waitForResponse("**/api/stats?map=world");
  await page.goto("/en/stats");
  await page.getByRole("button", { name: "Weekly Challenge" }).click();
  await late;
  await page.waitForTimeout(200);
  await expect(page.getByTestId("played")).toHaveText("1");
});

for (const map of ["egypt", "saudi", "iraq", "tunisia"]) {
  test(`the ${map} map has a daily of its own`, async ({ page }) => {
    const game = await openGame(page, `/ar/play/${map}`);
    expect(game.map).toBe(map);
    await win(page, game, "ar");
    await expect(page.getByTestId("answer").getByRole("listitem")).toHaveCount(
      solve(game.start, game.end, [], map).length + 2,
    );
  });
}

test("maps can be searched and pinned", async ({ page }) => {
  await page.goto("/en/maps");
  await expect(page.getByRole("heading", { name: "Arab countries" })).toBeVisible();
  await page.getByRole("button", { name: "Pin : Egypt" }).click();
  await page.reload();
  await expect(page.getByRole("heading", { level: 2 }).first()).toHaveText("Pinned");
  await page.getByRole("searchbox").fill("tun");
  await expect(page.getByRole("listitem").filter({ hasText: "Places" })).toHaveCount(1);
  await page.getByRole("link", { name: "Play : Tunisia" }).click();
  await expect(page).toHaveURL(/\/en\/play\/tunisia$/);
});

test("bonus round: flags are matched, and only the count is told", async ({ page }) => {
  await win(page, await openGame(page, "/en/archive/world/2026-12-04"), "en");
  await page.getByText("Bonus rounds").click();
  const round = page.getByTestId("match-flag");
  const units = Object.values(pack().units);
  const rows = round.getByRole("group");
  await expect(rows.first()).toBeVisible();
  const count = await rows.count();
  const pick = async (row: number, name: string) => {
    const flag = units.find((u) => u.names.en === name)?.flag;
    await rows.nth(row).locator("label", { has: page.locator(`img[src="/flags/${flag}.svg"]`) }).click();
  };
  const names = await rows.locator("legend").allInnerTexts();
  for (let i = 0; i < count; i++) await pick(i, names[i ? i : 1] as string);
  await round.getByRole("button", { name: "Check" }).click();
  await expect(round.getByTestId("score")).toHaveText(`Correct: ${count - 1} of ${count}`);
  await pick(0, names[0] as string);
  await round.getByRole("button", { name: "Check" }).click();
  await expect(round.getByTestId("score")).toHaveText("All correct!");
  expect(await rows.first().locator("img").first().evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0);
});

test("bonus round: Common Ground can be played or given up", async ({ page }) => {
  // Turkey to Italy: both are in the G20 and in NATO.
  await win(page, await openGame(page, "/en/archive/world/2026-12-13"), "en");
  await page.getByText("Bonus rounds").click();
  await expect(page.getByTestId("facts").getByRole("listitem")).toHaveText([
    "Is in the G20",
    "Is in NATO",
  ]);
  const note = page.getByTestId("common-note");
  await guess(page, "Canada");
  await expect(note).toContainText("Found 1 of 5");
  await guess(page, "Spain");
  await expect(note).toContainText("Not Spain");
  await page.getByRole("button", { name: "Show the answers" }).click();
  await expect(page.getByText("United Kingdom")).toBeVisible();
});
