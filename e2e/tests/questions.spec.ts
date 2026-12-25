import { readFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";
import { noViolations } from "./helpers";

type Asked = { id: string; answer: string };
const answers = new Map(
  (
    JSON.parse(readFileSync(new URL("../../data/packs/questions.json", import.meta.url), "utf8"))
      .questions as Asked[]
  ).map((q) => [q.id, q.answer]),
);

/** Opens the page and says which city answers each of today's questions. */
async function open(page: Page, lang: string) {
  const heard = page.waitForResponse((r) => r.url().includes("/api/questions"));
  await page.goto(`/${lang}/questions`);
  const body = await (await heard).json();
  return (body.questions as { id: string }[]).map((q) => answers.get(q.id) as string);
}
const city = (page: Page, id: string) => page.locator(`[data-city="${id}"]`);

test("three questions: right, second try, and missed @desktop", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const [first, second, third] = (await open(page, "en")) as [string, string, string];
  const wrong = async (answer: string) => {
    await page.locator(`[data-city]:enabled:not([data-city="${answer}"])`).first().click();
  };
  const next = () => page.getByRole("button", { name: "Next question" }).click();

  await expect(page.locator("[data-city]")).toHaveCount(4);
  await city(page, first).click();
  await expect(page.getByTestId("fact")).toContainText("Right first time!");
  await expect(page.locator('[data-pin="right"]')).toHaveCount(1);
  await noViolations(page);
  await next();

  await wrong(second);
  await expect(page.getByTestId("clue")).toContainText(/\d+ km away, to the (north|south|east|west)/);
  await expect(page.locator('[data-pin="wrong"]')).toHaveCount(1);
  await noViolations(page);
  // Leaving and coming back keeps the used try.
  await page.reload();
  await expect(page.getByTestId("clue")).toBeVisible();
  await city(page, second).click();
  await expect(page.getByTestId("fact")).toContainText("Right!");
  await next();

  await wrong(third);
  await expect(page.getByTestId("clue")).toBeVisible();
  await wrong(third);
  await expect(page.getByTestId("fact")).toContainText("This is the city");
  await page.getByRole("button", { name: "My result" }).click();
  await expect(page.getByTestId("marks")).toHaveText("✅🟧🟥");
  await noViolations(page);
  await page.getByRole("button", { name: "Copy result" }).click();
  const text = await page.evaluate(() => navigator.clipboard.readText());
  expect(text).toContain("✅🟧🟥");
  await page.reload();
  await expect(page.getByTestId("marks")).toBeVisible();
});

test("the questions read right in Arabic", async ({ page }) => {
  const [first] = await open(page, "ar");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("مدينة");
  await city(page, first as string).click();
  await expect(page.getByTestId("fact")).toContainText("صحيح من أول مرة");
});
