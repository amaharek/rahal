import { expect, test } from "@playwright/test";
import { guess, nameOf, openGame, solve } from "./helpers";

test("the game can be played without a map", async ({ page }) => {
  await page.goto("/en/settings");
  await page.getByText("No map").click();
  await openGame(page, "/en/r/world/ESP-AUT");
  await expect(page.locator('svg[role="img"]')).toHaveCount(0);
  await guess(page, "France");
  await guess(page, "Italy");
  // Once it is over, the map shows what happened.
  await expect(page.locator('svg[role="img"]')).toBeVisible();
});

test("the look and the map's shape are remembered", async ({ page }) => {
  await openGame(page, "/en/r/world/NOR-GRC");
  const norway = page.locator('path[data-look="end"]').first();
  const before = await norway.getAttribute("d");
  await page.goto("/en/settings");
  await page.getByText("Mercator", { exact: true }).click();
  await page.getByText("High contrast", { exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "contrast");
  await openGame(page, "/en/r/world/NOR-GRC");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "contrast");
  await expect(norway).toBeVisible();
  expect(await norway.getAttribute("d")).not.toBe(before);
});

test("after the daily: result to share, countdown, reminder and stats", async ({ browser }) => {
  const context = await browser.newContext({
    locale: "en-GB",
    permissions: ["clipboard-read", "clipboard-write"],
  });
  const page = await context.newPage();
  const copied = () => page.evaluate(() => navigator.clipboard.readText());
  const game = await openGame(page, "/en");
  const path = solve(game.start, game.end);
  for (const id of path) await guess(page, nameOf(id, "en"));
  await page.getByRole("button", { name: "Copy result" }).click();
  await expect.poll(copied).toContain("✅".repeat(path.length));
  expect(await copied()).not.toContain(nameOf(path[0] as string, "en"));
  await expect(page.getByText(/^\d\d:\d\d:\d\d$/)).toBeVisible();
  const reminder = page.locator("details", { hasText: "Remind me every day" });
  await reminder.locator("summary").click();
  const file = page.waitForEvent("download");
  await reminder.getByText("Add to calendar").click();
  expect((await file).suggestedFilename()).toMatch(/\.ics$/);
  await page.goto("/en/stats");
  await page.getByRole("button", { name: "Copy my stats" }).click();
  await expect.poll(copied).toMatch(/Games.*1/);
  await context.close();
});

test("installs to the home screen, with real icons", async ({ page, request }) => {
  await page.goto("/ar");
  const link = await page.locator('link[rel="manifest"]').getAttribute("href");
  const manifest = await (await request.get(link as string)).json();
  expect(manifest).toMatchObject({ display: "standalone", dir: "rtl", start_url: "/" });
  for (const size of [192, 512]) {
    const icon = manifest.icons.find((i: { sizes: string }) => i.sizes === `${size}x${size}`);
    const picture = await (await request.get(icon.src)).body();
    // A PNG keeps its width in bytes 16 to 19.
    expect(picture.subarray(1, 4).toString()).toBe("PNG");
    expect(picture.readUInt32BE(16)).toBe(size);
  }
});

test("feedback can be sent without an account", async ({ page }) => {
  await page.goto("/ar/feedback");
  await page.getByRole("textbox").first().fill("رسالة تجربة من الاختبارات");
  await page.getByRole("button", { name: "أرسل" }).click();
  await expect(page.getByRole("status").filter({ hasText: /\S/ })).toBeVisible();
});
