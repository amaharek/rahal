import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { guess, nameOf, openGame, solve } from "./helpers";

const PAGES = ["", "/help", "/settings", "/feedback", "/privacy", "/stats", "/account", "/practice", "/archive", "/maps", "/weekly", "/rankings", "/race", "/questions"];
const LANGS = ["ar", "ur", "fa", "en", "es", "tr", "fr", "id"];

for (const lang of LANGS) {
  // Every page in Arabic and English. The other languages share the layout, so three pages will do.
  const pages = ["ar", "en"].includes(lang) ? PAGES : ["", "/help", "/account"];
  for (const path of pages) {
    test(`accessible: /${lang}${path} @desktop`, async ({ page }) => {
      if (path) await page.goto(`/${lang}${path}`);
      else {
        const game = await openGame(page, `/${lang}`);
        await guess(page, nameOf(solve(game.start, game.end)[0] as string, lang));
        await expect(page.getByTestId("guesses").locator("li")).toHaveCount(1);
      }
      for (const theme of ["light", "dark", "contrast"]) {
        await page.evaluate((t) => {
          document.documentElement.dataset.theme = t;
        }, theme);
        const { violations } = await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
          .analyze();
        expect(violations.map((v) => `${theme}: ${v.id} ${v.nodes[0]?.html}`)).toEqual([]);
      }
      // Nothing may push the page wider than the screen.
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
      ).toBeLessThanOrEqual(0);
    });
  }
}

test("the menu fits on one line in every language @desktop", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 700 });
  for (const lang of LANGS) {
    await page.goto(`/${lang}/privacy`);
    const tops = await page
      .locator("header nav")
      .first()
      .locator("a")
      .evaluateAll((links) => links.map((l) => [l.getBoundingClientRect().top, l.getClientRects().length]));
    expect(tops, lang).toHaveLength(5);
    expect(new Set(tops.map(String)).size, lang).toBe(1);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
      lang,
    ).toBeLessThanOrEqual(0);
  }
});

test("playable within 2 seconds on a mid-range phone on 4G", async ({ page }) => {
  // R-38. The usual stand-in for such a phone: 4x slower processor, 1.6 Mbps up to 9 Mbps line.
  const session = await page.context().newCDPSession(page);
  await session.send("Network.enable");
  await session.send("Network.emulateNetworkConditions", {
    offline: false,
    latency: 60,
    downloadThroughput: (9 * 1024 * 1024) / 8,
    uploadThroughput: (3 * 1024 * 1024) / 8,
  });
  await session.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  const began = Date.now();
  await page.goto("/ar", { waitUntil: "commit" });
  await expect(page.getByRole("button", { name: "خمّن" })).toBeEnabled();
  await expect(page.locator('path[data-look="end"]')).toHaveCount(2);
  const took = Date.now() - began;
  test.info().annotations.push({ type: "playable after", description: `${took} ms` });
  console.log(`playable after ${took} ms`);
  expect(took).toBeLessThan(2000);
});
