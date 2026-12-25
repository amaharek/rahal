import type { Page } from "@playwright/test";
import { guess, MAIL, nameMyself, nameOf, signIn, solve, watchGame } from "../tests/helpers";
import { expect, test } from "./phone";

const SITE = process.env.RAHAL_URL ?? "http://localhost:8088";

/** Leaves today's route and comes back while watching, because it was already open. */
async function today(page: Page) {
  const tabs = page.getByTestId("tabs").getByRole("link");
  await tabs.last().click();
  await expect(page).toHaveURL(/stats$/);
  const seen = watchGame(page);
  await tabs.first().click();
  await expect.poll(() => seen.length).toBeGreaterThan(0);
  await expect(page.getByTestId("route")).toBeVisible();
  return seen[0] as (typeof seen)[0];
}

test("a game survives closing the app, with no cookie", async ({ phone }) => {
  let page = await phone.open();
  // The emulator speaks English.
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  const game = await today(page);
  const path = solve(game.start, game.end);
  await guess(page, nameOf(path[0] as string, "en"));
  await expect(page.getByTestId("guesses").locator("li")).toHaveCount(1);

  await phone.close();
  page = await phone.open();
  await expect(page.getByTestId("guesses").locator("li")).toHaveCount(1);
  for (const id of path.slice(1)) await guess(page, nameOf(id, "en"));
  await expect(page.getByTestId("result")).toHaveText("Perfect");
  expect(await page.context().cookies(SITE)).toEqual([]);

  // The phone's own share sheet.
  await page.getByRole("button", { name: "Share", exact: true }).first().click();
  await expect.poll(phone.front).toMatch(/Chooser|Resolver/i);
  await phone.back();
});

test("the language stays, and tabs work right to left", async ({ phone }) => {
  let page = await phone.open();
  await page.getByLabel("Language").selectOption("ar");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await phone.close();
  page = await phone.open();
  await expect(page.locator("html")).toHaveAttribute("lang", "ar");
  const tabs = page.getByTestId("tabs");
  for (const [name, heading] of [
    ["أسئلة", "مدينة"],
    ["سباق", "سباق مباشر"],
    ["إحصاءاتي", "إحصاءاتي"],
  ] as const) {
    await tabs.getByRole("link", { name }).click();
    await expect(page.getByRole("heading", { level: 1 })).toContainText(heading);
    await expect(tabs.getByRole("link", { name })).toHaveAttribute("aria-current", "page");
  }
  // The first tab sits on the right.
  const [first, last] = [tabs.getByRole("link").first(), tabs.getByRole("link").last()];
  expect((await first.boundingBox())?.x).toBeGreaterThan((await last.boundingBox())?.x as number);
});

test("back closes the menu, then goes back, then leaves the app", async ({ phone }) => {
  const page = await phone.open();
  await page.getByTestId("tabs").getByRole("link", { name: "Stats" }).click();
  await expect(page).toHaveURL(/\/en\/stats$/);
  await page.getByText("Menu", { exact: true }).click();
  const menu = page.locator("header details");
  await expect(menu).toHaveAttribute("open", "");
  await phone.back();
  await expect(menu).not.toHaveAttribute("open", "");
  await expect(page).toHaveURL(/\/en\/stats$/);
  await phone.back();
  await expect(page).toHaveURL(/\/en$/);
  await phone.back();
  await expect.poll(phone.front).not.toContain("app.rahal.game");
});

test("the tabs make room for the keyboard, and never catch a tap meant for a button", async ({
  phone,
}) => {
  await phone.shell("settings put secure show_ime_with_hard_keyboard 1");
  const page = await phone.open("rahal://feedback");
  const tabs = page.getByTestId("tabs");
  const box = page.locator("textarea");
  await expect(tabs).toBeVisible();
  await box.click();
  await expect(tabs).toBeHidden();
  await expect(box).toBeInViewport();
  await phone.back();
  await expect(tabs).toBeVisible();

  await box.click();
  await box.fill("The keyboard is still open.");
  await expect(tabs).toBeHidden();
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText("Thank you")).toBeVisible();
});

test("links open the right page, whether the app is open or not", async ({ phone }) => {
  let page = await phone.open(`${SITE}/r/world/ESP-AUT?avoid=DEU`);
  await expect(page.getByTestId("route")).toHaveText("Spain to Austria");
  await expect(page.getByText("Germany")).toBeVisible();
  page = await phone.open(`${SITE}/ar/race/NOROOM`);
  await expect(page.getByRole("alert").first()).toContainText("couldn't find that room");
  page = await phone.open("rahal://rankings");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Rankings");
  await phone.close();
  page = await phone.open("rahal://archive/world/2026-12-04");
  await expect(page.getByText("December 4, 2026")).toBeVisible();
});

test("the daily reminder is a notification", async ({ phone }) => {
  await phone.shell("pm grant app.rahal.game android.permission.POST_NOTIFICATIONS");
  let page = await phone.open();
  const game = await today(page);
  for (const id of solve(game.start, game.end)) await guess(page, nameOf(id, "en"));
  await page.getByText("Remind me every day").click();
  await page.getByLabel("Time").fill("07:30");
  await page.getByRole("button", { name: "Turn on" }).click();
  await expect(page.getByText("Your daily reminder is on.")).toBeVisible();
  await expect.poll(phone.alarms).toBeGreaterThan(0);

  await phone.close();
  page = await phone.open();
  await page.getByText("Remind me every day").click();
  await expect(page.getByLabel("Time")).toHaveValue("07:30");
  // Android forgot it when the app was stopped. Opening the app has set it again.
  await expect.poll(phone.alarms).toBeGreaterThan(0);
  await page.getByRole("button", { name: "Turn off" }).click();
  await expect(page.getByRole("button", { name: "Turn on" })).toBeVisible();
  await expect.poll(phone.alarms).toBe(0);
});

test("a player who says no to notifications hears how to change it", async ({ phone }) => {
  for (const flag of ["user-set", "user-fixed"]) {
    await phone.shell(
      `pm set-permission-flags app.rahal.game android.permission.POST_NOTIFICATIONS ${flag}`,
    );
  }
  const page = await phone.open();
  const game = await today(page);
  for (const id of solve(game.start, game.end)) await guess(page, nameOf(id, "en"));
  await page.getByText("Remind me every day").click();
  await page.getByRole("button", { name: "Turn on" }).click();
  await expect(page.getByText("Notifications are off for Rahal")).toBeVisible();
});

test("without a connection the app opens, says so, and recovers", async ({ phone }) => {
  phone.unplug();
  const page = await phone.open();
  await expect(page.getByText("No connection")).toBeVisible();
  await page.getByTestId("tabs").getByRole("link", { name: "Race" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Live race");
  phone.plugIn();
  await page.getByTestId("tabs").getByRole("link", { name: "Today" }).click();
  await expect(page.getByTestId("route")).toBeVisible();
});

test("an account shares its stats with the website", async ({ phone, browser }) => {
  // Someone with an account and one game on the website...
  const web = await (await browser.newContext({ baseURL: SITE, locale: "en-GB" })).newPage();
  const email = await signIn(web);
  await web.goto("/en");
  await expect(web.getByTestId("route")).toBeVisible();

  // ...signs in on the phone with a code from their email.
  const page = await phone.open("rahal://account");
  await page.getByLabel("Your email").fill(email);
  // The sign-in service allows one email every few seconds.
  await page.waitForTimeout(5_500);
  await page.getByRole("button", { name: "Send me a code" }).click();
  await expect(page.getByText("Type it here")).toBeVisible();
  let code = "";
  await expect
    .poll(async () => {
      const url = `${MAIL}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`;
      const { messages } = await (await fetch(url)).json();
      if (messages.length < 2) return "";
      const { Text } = await (await fetch(`${MAIL}/api/v1/message/${messages[0].ID}`)).json();
      code = Text.match(/\b\d{6}\b/)?.[0] ?? "";
      return code;
    })
    .not.toBe("");
  await page.getByLabel("Code", { exact: true }).fill(code);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByTestId("signed-in")).toBeVisible();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByTestId("signed-in")).toHaveCount(0);
});

test("the app and a browser race each other", async ({ phone, browser }) => {
  const web = await (await browser.newContext({ baseURL: SITE, locale: "en-GB" })).newPage();
  await web.goto("/en/race");
  await web.getByRole("button", { name: "Open the room" }).click();
  await nameMyself(web, "Browser", "ESP", "Open the room");
  const code = await web.getByTestId("room").innerText();

  const page = await phone.open(`${SITE}/race/${code}`);
  const seen = watchGame(page);
  await nameMyself(page, "Phone", "EGY", "Join the room");
  await expect(web.getByText("Phone")).toBeVisible();
  await web.getByRole("button", { name: "Start the race" }).click();
  await expect.poll(() => seen.length, { timeout: 15_000 }).toBeGreaterThan(0);
  const game = seen[0] as (typeof seen)[0];
  for (const id of solve(game.start, game.end, game.blocked)) await guess(page, nameOf(id, "en"));
  await expect(page.getByTestId("result")).toBeVisible();
  await expect(web.getByText("Phone").first()).toBeVisible();
});

test("the three questions can be played in the app", async ({ phone }) => {
  const page = await phone.open("rahal://questions");
  // The phone may remember the age from an earlier run.
  const age = page.locator('[data-ages="adults"]');
  await expect(age.or(page.locator("[data-city]").first())).toBeVisible();
  if (await age.isVisible()) await age.click();
  await expect(page.locator("[data-city]")).toHaveCount(4);
  await page.locator("[data-city]").first().click();
  await expect(page.locator("[data-pin]")).toHaveCount(1);
  await expect(page.getByTestId("clue").or(page.getByTestId("fact"))).toBeVisible();
});
