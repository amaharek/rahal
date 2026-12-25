import { expect, test } from "@playwright/test";
import { guess, nameMyself, nameOf, noViolations, solve, watchGame } from "./helpers";

test("two people race, one loses the connection, and they race again", async ({ browser }) => {
  const [first, second] = [
    await browser.newContext({ locale: "ar-EG" }),
    await browser.newContext({ locale: "en-GB" }),
  ];
  const [host, friend] = [await first.newPage(), await second.newPage()];
  const games = watchGame(friend);
  await host.goto("/ar/race");
  await host.getByRole("button", { name: "افتح الغرفة" }).click();
  await nameMyself(host, "ليلى", "TUN", "افتح الغرفة");
  const code = await host.getByTestId("room").innerText();
  await expect(host.getByRole("button", { name: "ابدأ السباق" })).toBeDisabled();

  // A guest comes in by the short code.
  await friend.goto("/en/race");
  await friend.getByLabel("Have a room code?").fill(code.toLowerCase());
  await friend.getByRole("button", { name: "Go to the room" }).click();
  await expect(friend.getByTestId("people")).toContainText("ليلى");
  await nameMyself(friend, "Theo", "FRA", "Join the room");
  await expect(friend.getByText("Waiting for ليلى")).toBeVisible();
  await expect(host.getByTestId("people").locator("li")).toHaveCount(2);
  await noViolations(host);
  await host.getByRole("button", { name: "ابدأ السباق" }).click();
  await expect(host.getByRole("timer")).toBeVisible();
  await expect(friend.getByRole("timer")).toBeVisible();

  await expect(friend.getByTestId("route")).toBeVisible();
  await expect.poll(() => games.length).toBeGreaterThan(0);
  const game = games[0];
  if (!game) throw new Error("no game");
  const path = solve(game.start, game.end, game.blocked);
  await guess(friend, nameOf(path[0] as string, "en"));
  // The other player sees the mark, not the name.
  const theo = host.getByTestId("racers").locator("li", { hasText: "Theo" });
  await expect(theo).toContainText("عدد المحاولات: ١");
  await expect(theo).not.toContainText(nameOf(path[0] as string, "ar"));

  // Into a tunnel and out again: the guess is still there.
  await second.setOffline(true);
  await expect(friend.getByText("Connection lost")).toBeVisible();
  await expect(theo).toContainText("الاتصال مقطوع");
  await second.setOffline(false);
  await expect(friend.getByText("Connection lost")).toBeHidden();
  await expect(friend.getByTestId("guesses").locator("li")).toHaveCount(1);
  await expect(theo).not.toContainText("الاتصال مقطوع");
  await noViolations(friend);

  for (const id of path) await guess(host, nameOf(id, "ar"));
  await expect(friend.getByText("ليلى connected them first!")).toBeVisible();
  for (const id of path.slice(1)) await guess(friend, nameOf(id, "en"));
  // Over: everyone's route is open now.
  await expect(theo).toContainText(nameOf(path[0] as string, "ar"));
  await expect(friend.getByTestId("race")).toContainText("Race result");
  await noViolations(friend);
  await host.getByRole("button", { name: "سباق جديد" }).click();
  await expect(friend.getByRole("timer")).toBeVisible();
  await expect(friend.getByTestId("guesses")).toHaveCount(0);
  await expect(friend.getByTestId("route")).toBeVisible();
  await first.close();
  await second.close();
});

test("a wrong room code says so", async ({ page }) => {
  await page.goto("/en/race/ZZZZZZ");
  await expect(page.getByRole("alert").first()).toContainText("couldn't find that room");
});
