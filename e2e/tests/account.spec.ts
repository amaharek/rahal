import { expect, test } from "@playwright/test";
import { guess, nameOf, openGame, solve } from "./helpers";

const MAIL = process.env.RAHAL_MAIL_URL ?? "http://localhost:8026";

test("guest stats follow the player through sign-in to a second device", async ({ browser }) => {
  const email = `player-${Date.now()}-${Math.round(Math.random() * 1e6)}@example.test`;
  const phone = await browser.newContext({ locale: "ar-EG" });
  const page = await phone.newPage();
  const game = await openGame(page, "/ar");
  for (const id of solve(game.start, game.end)) await guess(page, nameOf(id, "ar"));
  await expect(page.getByTestId("world")).toBeVisible();

  const mailFor = async (count: number) => {
    let id = "";
    await expect
      .poll(async () => {
        const url = `${MAIL}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`;
        const { messages } = await (await fetch(url)).json();
        id = messages[0]?.ID ?? "";
        return messages.length;
      })
      .toBe(count);
    return (await (await fetch(`${MAIL}/api/v1/message/${id}`)).json()) as { HTML: string };
  };

  // First device: by the link in the email, which is in Arabic.
  await page.goto("/ar/account");
  await page.getByLabel("بريدك الإلكتروني").fill(email);
  await page.getByRole("button", { name: "أرسل رابط الدخول" }).click();
  await expect(page.getByLabel("الرمز", { exact: true })).toBeVisible();
  const first = await mailFor(1);
  expect(first.HTML).toContain("اضغط الزر");
  expect(first.HTML).toContain('dir="rtl"');
  const link = first.HTML.match(/href="([^"]+)"/)?.[1]?.replaceAll("&amp;", "&") as string;
  await page.goto(link);
  await expect(page.getByTestId("signed-in")).toBeVisible();
  expect(page.url()).not.toContain("access_token");

  // Second device: by typing the code, in English.
  await page.waitForTimeout(5200); // the sign-in service allows one email every 5 seconds
  const laptop = await browser.newContext({ locale: "en-GB" });
  const other = await laptop.newPage();
  await other.goto("/en/account");
  await other.getByLabel("Your email").fill(email);
  await other.getByRole("button", { name: "Send me a link" }).click();
  await expect(other.getByLabel("Code", { exact: true })).toBeVisible();
  const second = await mailFor(2);
  expect(second.HTML).toContain("Press the button");
  const code = second.HTML.match(/>\s*(\d{6})\s*</)?.[1] as string;
  await other.getByLabel("Code", { exact: true }).fill(code);
  await other.getByRole("button", { name: "Sign in" }).click();
  await expect(other.getByTestId("signed-in")).toBeVisible();
  await other.goto("/en/stats");
  await expect(other.getByTestId("played")).toHaveText("1");
  await expect(other.getByTestId("streak")).toHaveText("1");
  await phone.close();
  await laptop.close();
});

test("a guest moves stats with a code, after a warning", async ({ browser }) => {
  const [old, fresh] = [await browser.newContext(), await browser.newContext()];
  const [from, to] = [await old.newPage(), await fresh.newPage()];
  const game = await openGame(from, "/en");
  for (const id of solve(game.start, game.end)) await guess(from, nameOf(id, "en"));
  await expect(from.getByTestId("result")).toBeVisible();
  await from.goto("/en/account");
  await from.getByRole("button", { name: "Make a code" }).click();
  const code = await from.getByTestId("code").innerText();
  await to.goto("/en/account");
  await to.getByLabel("Code from the other device").fill(code);
  await to.getByRole("button", { name: "Check" }).click();
  await expect(to.getByRole("alertdialog")).toContainText("Games that will move here: 1");
  await to.getByRole("button", { name: "Move the stats" }).click();
  await to.goto("/en/stats");
  await expect(to.getByTestId("played")).toHaveText("1");
});

test("hard mode hides names on the map until the game ends", async ({ page }) => {
  await page.goto("/en/settings");
  await page.getByText("Hard: no names on the map").click();
  await openGame(page, "/en/r/world/ESP-AUT");
  await guess(page, "France");
  await expect(page.locator('path[data-look="on_track"]')).toHaveCount(1);
  await expect(page.locator("svg text")).toHaveCount(0);
  await guess(page, "Italy");
  await expect(page.getByTestId("result")).toBeVisible();
  await expect(page.locator("svg text")).toHaveCount(4);
});
