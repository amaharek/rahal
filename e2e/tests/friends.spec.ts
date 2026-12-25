import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { guess, nameOf, openGame, signIn, solve } from "./helpers";

async function name(page: Page, nickname: string, country: string, button: string) {
  await page.getByRole("textbox").first().fill(nickname);
  await page.locator("form select").selectOption(country);
  await page.getByRole("button", { name: button, exact: true }).click();
}

test("two guests on two devices finish one challenge", async ({ browser }) => {
  const [first, second] = [
    await browser.newContext({ locale: "ar-EG" }),
    await browser.newContext({ locale: "en-GB" }),
  ];
  const [host, friend] = [await first.newPage(), await second.newPage()];
  await openGame(host, "/ar/r/world/ESP-AUT");
  await guess(host, "فرنسا");
  await guess(host, "إيطاليا");
  await expect(host.getByTestId("result")).toBeVisible();
  await host.getByRole("button", { name: "أنشئ رابط التحدي" }).click();
  await name(host, "سلمى", "MAR", "أنشئ رابط التحدي");
  const link = await host.getByTestId("challenge-link").innerText();
  expect(link).toMatch(/\/c\/[A-Z2-9]{8}$/);

  // The friend opens it in their own language, with no account. The route stays secret till then.
  await friend.goto(link);
  await expect(friend).toHaveURL(/\/en\/c\//);
  await expect(friend.getByTestId("entries")).toContainText("سلمى");
  const told = await (await friend.request.get(`/api/challenges/${link.slice(-8)}`)).text();
  expect(told).not.toMatch(/AUT|ESP|start|end/);
  const { violations } = await new AxeBuilder({ page: friend }).analyze();
  expect(violations.map((v) => `${v.id} ${v.nodes[0]?.html}`)).toEqual([]);
  await name(friend, "Theo", "FRA", "Start the challenge");
  await expect(friend.locator('input[role="combobox"]')).toBeVisible();
  await guess(friend, "France");
  await guess(friend, "Portugal");
  await guess(friend, "Italy");
  const board = friend.getByTestId("entries").locator("li");
  await expect(board).toHaveCount(2);
  await expect(board.nth(0)).toContainText("سلمى");
  await expect(board.nth(1)).toContainText("Theo");
  // The first player sees the friend's result without reloading.
  await expect(host.getByTestId("entries").locator("li")).toHaveCount(2, { timeout: 15_000 });
  // One try each: the link now leads to the finished game.
  await friend.goto(link);
  await expect(friend.getByTestId("result")).toBeVisible();
  await first.close();
  await second.close();
});

test("joining the ranking counts today's daily", async ({ page }) => {
  const game = await openGame(page, "/en");
  for (const id of solve(game.start, game.end)) await guess(page, nameOf(id, "en"));
  await page.getByRole("link", { name: "Join the ranking" }).click();
  // A guest is asked to sign in first.
  await expect(page.getByRole("main").getByRole("link", { name: "Sign in" })).toBeVisible();
  await signIn(page);
  await page.goto("/en/rankings");
  await name(page, "kontol", "JOR", "Join");
  await expect(page.getByRole("main").getByRole("alert")).toContainText("another nickname");
  await name(page, "Marco Polo", "JOR", "Join");
  await expect(page.getByTestId("my-place")).toBeVisible();
  const mine = page.locator('tr[aria-current="true"]').first();
  await expect(mine).toContainText("Marco Polo");
  await expect(mine).toContainText("100");
  await page.getByRole("button", { name: "My country", exact: true }).click();
  await page.getByRole("button", { name: "This week", exact: true }).click();
  await expect(page.locator('tr[aria-current="true"]').first()).toContainText("Marco Polo");
  await page.getByRole("button", { name: "Country against country" }).click();
  await expect(page.getByRole("main")).toContainText("at least 20");
  await page.goto("/en/account");
  await expect(page.getByLabel("Country you represent")).toBeDisabled();
});
