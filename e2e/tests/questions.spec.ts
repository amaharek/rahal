import { readFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";
import { noViolations } from "./helpers";

type Names = Record<string, string>;
type Bank = {
  places: Record<string, { names: Names; old?: Names }>;
  questions: { id: string; ask: string; answer: string; more: Names }[];
};
const bank: Bank = JSON.parse(
  readFileSync(new URL("../../data/packs/questions.json", import.meta.url), "utf8"),
);
type Sent = { id: string; choices: { id: string; name: string }[] };

/** Which button is right. When the choices are old names, only what they say can tell. */
function solve({ id, choices }: Sent, lang: string): string {
  const { ask, answer } = bank.questions.find((q) => q.id === id) as Bank["questions"][0];
  if (ask !== "before") return answer;
  const name = bank.places[answer]?.old?.[lang];
  return choices.find((c) => c.name === name)?.id as string;
}

type Ages = "kids" | "teens" | "adults";

/** Opens the page, says how old we are, and tells which choice answers each question. */
async function open(page: Page, lang: string, ages: Ages = "adults") {
  const heard = page.waitForResponse((r) => r.url().includes("/api/questions"));
  await page.goto(`/${lang}/questions`);
  await page.locator(`[data-ages="${ages}"]`).click();
  const body = await (await heard).json();
  return (body.questions as Sent[]).map((q) => solve(q, lang));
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
  await expect(page.getByTestId("more")).toContainText("Know more");
  await expect(page.locator('[data-pin="right"]')).toHaveCount(1);
  await noViolations(page);
  await next();

  await wrong(second);
  await expect(page.getByTestId("clue")).toContainText(
    /\d+ km away, to the (north|south|east|west)|the old name of/,
  );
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
  await expect(page.getByTestId("fact")).toContainText(/This (is the city|was the old name)/);
  await page.getByRole("button", { name: "My result" }).click();
  await expect(page.getByTestId("marks")).toHaveText("✅🟧🟥");
  await noViolations(page);
  // What there was to learn can be read again.
  await page.getByText("Know more").first().click();
  const learned = bank.questions.map((q) => q.more.en);
  expect(learned).toContain(await page.locator("details[open] > p").innerText());
  await page.getByRole("button", { name: "Copy result" }).click();
  const text = await page.evaluate(() => navigator.clipboard.readText());
  expect(text).toContain("✅🟧🟥");
  await page.reload();
  await expect(page.getByTestId("marks")).toBeVisible();
});

test("the age is asked once, and picks the questions", async ({ page }) => {
  let asked = 0;
  page.on("request", (r) => {
    if (r.url().includes("/api/questions")) asked += 1;
  });
  await page.goto("/en/questions");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("How old are you?");
  await noViolations(page);
  expect(asked).toBe(0);
  const forKids = page.waitForRequest(/api\/questions\?.*ages=kids/);
  await page.getByRole("button", { name: "Under 12" }).click();
  await forKids;
  await expect(page.locator("[data-city]")).toHaveCount(4);
  const again = page.waitForRequest(/api\/questions\?.*ages=kids/);
  await page.reload();
  await again;
  await expect(page.locator("[data-city]")).toHaveCount(4);
  // Changed in the settings, before the first answer.
  await page.goto("/en/settings");
  await expect(page.getByRole("radio", { name: "Under 12" })).toBeChecked();
  await page.getByText("12 to 17").click();
  const forTeens = page.waitForRequest(/api\/questions\?.*ages=teens/);
  await page.goto("/en/questions");
  await forTeens;
  await expect(page.locator("[data-city]")).toHaveCount(4);
});

test("the questions read right in Arabic", async ({ page }) => {
  const [first] = await open(page, "ar");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("مدينة");
  await city(page, first as string).click();
  await expect(page.getByTestId("fact")).toContainText("صحيح من أول مرة");
});

test("the old name of a city: a wrong one says whose it is", async ({ page }) => {
  // Which day asks for an old name changes, so this one is made up.
  const place = (city: string, name: string, country: string, at: [number, number]) => ({
    city,
    name,
    country,
    at,
  });
  const names = ["Smyrna", "Constantinople", "Neapolis", "Philadelphia"];
  const question = {
    id: "istanbul-before",
    ask: "before",
    about: "Istanbul",
    choices: names.map((name, i) => ({ id: `name-${i + 1}`, name })),
    tries: [] as object[],
    answer: null as object | null,
  };
  await page.route("**/api/questions?*", (route) => {
    const city = route.request().postDataJSON()?.city;
    if (city === "name-1") {
      question.tries = [{ ...place(city, "Izmir", "TUR", [27.13, 38.42]), km: 329, way: 28 }];
    }
    if (city === "name-2") {
      const right = place(city, "Istanbul", "TUR", [28.96, 41.01]);
      question.answer = { ...right, right: true, fact: "A fact.", more: "And more." };
    }
    const next_at = new Date(Date.now() + 3_600_000).toISOString();
    const done = question.answer !== null;
    return route.fulfill({ json: { day: "2027-01-06", questions: [question], done, next_at } });
  });
  await page.goto("/en/questions");
  await page.locator('[data-ages="adults"]').click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("called before");
  await city(page, "name-1").click();
  await expect(page.getByTestId("clue")).toContainText(
    "Not Smyrna. That is the old name of Izmir. You have one more try.",
  );
  await expect(page.locator('[data-pin="wrong"]')).toHaveCount(1);
  await noViolations(page);
  await city(page, "name-2").click();
  await expect(page.getByTestId("fact")).toContainText("Right! Constantinople");
  await expect(page.getByTestId("more")).toContainText("And more.");
  await noViolations(page);
  await page.getByRole("button", { name: "My result" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "Istanbul" })).toContainText(
    "Istanbul: Constantinople",
  );
});
