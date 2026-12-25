import { expect, test } from "@playwright/test";
import { guess, nameOf, openGame, pack, solve } from "./helpers";

for (const lang of ["ar", "en"]) {
  test(`a perfect game in ${lang} @desktop`, async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    const game = await openGame(page, `/${lang}`);
    await expect(page.locator("html")).toHaveAttribute("dir", lang === "ar" ? "rtl" : "ltr");
    await expect(page.getByTestId("route")).toContainText(nameOf(game.start, lang));
    for (const id of solve(game.start, game.end)) await guess(page, nameOf(id, lang));
    await expect(page.getByTestId("result")).toHaveText(lang === "ar" ? "مثالي" : "Perfect");
    await expect(page.getByTestId("answer").locator("li")).toHaveCount(
      solve(game.start, game.end).length + 2,
    );

    await page.getByRole("button", { name: lang === "ar" ? "انسخ النتيجة" : "Copy result" }).click();
    const text = await page.evaluate(() => navigator.clipboard.readText());
    expect(text).toContain("✅");
    for (const id of [game.start, game.end, ...solve(game.start, game.end)]) {
      expect(text).not.toContain(nameOf(id, lang));
    }
    // Coming back shows the same finished game, not a new try.
    await page.reload();
    await expect(page.getByTestId("result")).toBeVisible();
  });

  test(`a lost game in ${lang}`, async ({ page }) => {
    const game = await openGame(page, `/${lang}`);
    const path = solve(game.start, game.end);
    const islands = Object.entries(pack().units)
      .filter(([id, u]) => !u.endpoint && u.coast && !path.includes(id))
      .slice(0, game.limit);
    for (const [i, [, unit]] of islands.entries()) {
      await guess(page, unit.names[lang] as string);
      if (i < islands.length - 1) {
        await expect(page.getByTestId("guesses").locator("li")).toHaveCount(i + 1);
      }
    }
    await expect(page.getByTestId("result")).toHaveText(
      lang === "ar" ? "انتهت المحاولات" : "Out of guesses",
    );
    for (const id of path) {
      await expect(page.getByTestId("answer")).toContainText(nameOf(id, lang));
    }
  });
}

test("a refused guess explains itself and costs nothing", async ({ page }) => {
  const game = await openGame(page, "/ar");
  await guess(page, "أطلانطس");
  await expect(page.getByTestId("problem")).toContainText("لا نعرف هذا الاسم");
  await guess(page, nameOf(game.start, "ar"));
  await expect(page.getByTestId("problem")).toContainText("البداية");
  await expect(page.getByTestId("guesses")).toHaveCount(0);
});

test("a guess whose answer got lost still counts once", async ({ page }) => {
  const game = await openGame(page, "/en");
  const [next] = solve(game.start, game.end).map((id) => nameOf(id, "en"));
  // The server hears the guess, but the signal drops before the answer arrives.
  await page.route("**/guesses", async (route) => void (await route.fetch(), await route.abort()), {
    times: 1,
  });
  const box = page.getByRole("combobox").last();
  await box.fill(next as string);
  await box.press("Enter");
  await expect(page.getByTestId("problem")).toContainText("No connection");
  await guess(page, next as string);
  await expect(page.getByTestId("guesses").locator("li")).toHaveCount(1);
  await expect(page.getByTestId("problem")).toHaveText("");
});

test("three hints open one after another", async ({ page }) => {
  const game = await openGame(page, "/ar");
  const length = solve(game.start, game.end).length;
  await page.getByRole("button", { name: "أظهر حدود مكان على الطريق" }).click();
  await expect(page.locator('path[data-look="outline"]')).toHaveCount(1);
  await page.getByRole("button", { name: "أظهر حدود كل الأماكن المتبقية" }).click();
  await expect(page.locator('path[data-look="outline"]')).toHaveCount(length);
  await page.getByRole("button", { name: "أظهر الحروف الأولى" }).click();
  await expect(page.getByTestId("initials")).toBeVisible();
});

test("a shared route opens in the friend's own language", async ({ browser }) => {
  for (const [locale, dir, name] of [
    ["ar-EG", "rtl", "إسبانيا"],
    ["en-GB", "ltr", "Spain"],
  ] as const) {
    const friend = await browser.newContext({ locale });
    const page = await friend.newPage();
    await page.goto("/r/world/ESP-AUT");
    await expect(page.locator("html")).toHaveAttribute("dir", dir);
    await expect(page.getByTestId("route")).toContainText(name);
    await friend.close();
  }
});

test("a whole game with the keyboard only @desktop", async ({ page }) => {
  await openGame(page, "/en/r/world/ESP-AUT");
  await page.getByRole("combobox").last().focus();
  await page.keyboard.type("fran");
  await expect(page.getByRole("listbox").getByRole("option").first()).toBeVisible();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("guesses")).toContainText("France");
  await expect(page.getByRole("combobox").last()).toHaveValue("");
  await page.keyboard.type("switz");
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("result")).toHaveText("Perfect");
});

test("nothing is counted before a yes", async ({ page }) => {
  const counted: string[] = [];
  page.on("request", (r) => r.url().includes("/api/events") && counted.push(r.url()));
  await openGame(page, "/en/r/world/ESP-AUT");
  // Nothing covers the guess box of someone who just arrived. We ask after their first game.
  await expect(page.getByRole("button", { name: "Yes" })).toHaveCount(0);
  await guess(page, "France");
  await guess(page, "Italy");
  await expect(page.getByRole("button", { name: "Yes" })).toBeVisible();
  expect(counted).toHaveLength(0);
  await page.getByRole("button", { name: "Yes" }).click();
  await expect.poll(() => counted.length).toBe(1);
  const ours = ["rahal_player", "NEXT_LOCALE"];
  for (const cookie of await page.context().cookies()) expect(ours).toContain(cookie.name);
});

for (const route of ["MAR-MKD", "PRT-BIH", "ZAF-CAF"]) {
  test(`names on the map stay clear of its edge and buttons: ${route}`, async ({ page }) => {
    await openGame(page, `/ar/r/world/${route}`);
    const buttons = await page.locator("svg + div button").first().boundingBox();
    const map = await page.locator('svg[role="img"]').boundingBox();
    const names = page.locator("svg text");
    await expect(names).toHaveCount(2);
    for (const name of await names.all()) {
      const box = await name.boundingBox();
      expect(box?.x).toBeGreaterThanOrEqual(map?.x ?? 0);
      expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(buttons?.x ?? 0);
    }
  });
}

test("every guess lands in its own place at once, in any order", async ({ page }) => {
  await openGame(page, "/en/r/world/LBY-IRQ");
  const look = (mark: string) => page.locator(`path[data-look="${mark}"]`);
  // Jordan is on the way, but nothing joins it to Libya yet.
  await guess(page, "Jordan");
  await expect(look("right")).toHaveCount(1);
  await expect(look("right")).not.toHaveAttribute("data-joined", "true");
  await expect(page.locator("svg text", { hasText: "Jordan" })).toBeVisible();
  await expect(page.getByTestId("latest")).toContainText("not joined yet");
  // Far away, and still on the map.
  await guess(page, "Japan");
  await expect(look("off_land")).toHaveCount(1);
  await expect(page.locator("svg text", { hasText: "Japan" })).toBeVisible();
  await guess(page, "Egypt");
  await guess(page, "Palestine");
  await expect(page.getByTestId("result")).toBeVisible();
  // The route is drawn from start to end.
  await expect(page.getByTestId("travelled")).toHaveCount(1);
  await expect(look("right")).toHaveAttribute("data-joined", "true");
});

test("Palestine is whole, and there is no Israel", async ({ page, request }) => {
  const places = await (await request.get("/api/maps/world/names?lang=en")).json();
  const names = places.flatMap((p: { name: string; en: string }) => [p.name, p.en]);
  expect(names).toContain("Palestine");
  expect(names.join()).not.toMatch(/israel/i);
  await openGame(page, "/en/r/world/EGY-LBN");
  await guess(page, "Israel");
  await expect(page.getByTestId("problem")).toContainText("don't know that name");
  await guess(page, "Palestine");
  await expect(page.getByTestId("result")).toHaveText("Perfect");
});

test("the map and the guess box fit above a phone's keyboard", async ({ page }) => {
  await openGame(page, "/ar/r/world/MAR-IRQ");
  await guess(page, "الجزائر");
  // About what is left of a small phone once the keyboard is open.
  await page.setViewportSize({ width: 390, height: 460 });
  await page.getByRole("combobox").last().blur();
  await page.getByRole("combobox").last().focus();
  const map = page.locator('svg[role="img"]');
  await expect.poll(async () => (await map.boundingBox())?.y).toBeGreaterThanOrEqual(0);
  const box = await page.getByRole("combobox").last().boundingBox();
  expect((box?.y ?? 999) + (box?.height ?? 0)).toBeLessThanOrEqual(460);
});
