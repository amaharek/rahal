import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

type Unit = { flag: string | null; names: Record<string, string>; pieces: string[]; endpoint: boolean; coast?: boolean };
type Pack = { units: Record<string, Unit>; edges: [string, string][] };

const packs = new Map<string, Pack>();
export function pack(map = "world"): Pack {
  let found = packs.get(map);
  if (!found) {
    found = JSON.parse(readFileSync(new URL(`../../data/packs/${map}/pack.json`, import.meta.url), "utf8"));
    packs.set(map, found as Pack);
  }
  return found as Pack;
}

export const nameOf = (id: string, lang: string, map = "world") =>
  pack(map).units[id]?.names[lang] ?? id;

/** A shortest answer, worked out from the public border data. */
export function solve(start: string, end: string, blocked: string[] = [], map = "world"): string[] {
  const near = new Map<string, string[]>();
  for (const [a, b] of pack(map).edges) {
    near.set(a, [...(near.get(a) ?? []), b]);
    near.set(b, [...(near.get(b) ?? []), a]);
  }
  const unit = (piece: string) => piece.split("#")[0] as string;
  const queue = [[`${start}#1`]];
  const seen = new Set(queue[0]);
  while (queue.length) {
    const path = queue.shift() as string[];
    const last = path.at(-1) as string;
    if (last === `${end}#1`) return path.slice(1, -1).map(unit);
    for (const next of near.get(last) ?? []) {
      const id = unit(next);
      if (seen.has(next) || blocked.includes(id)) continue;
      if ((id === start || id === end) && next !== `${end}#1`) continue;
      seen.add(next);
      queue.push([...path, next]);
    }
  }
  throw new Error(`No path from ${start} to ${end}`);
}

/** Watches for the game in the page's own traffic. Call before opening the page. */
export function watchGame(page: Page) {
  const seen: Record<string, unknown>[] = [];
  page.on("response", async (r) => {
    if (r.request().method() !== "POST" || !/\/api\/(games|daily|rooms\/\w+\/game)/.test(r.url())) return;
    const body = await r.json().catch(() => null);
    if (body?.start) seen.push(body);
  });
  return seen as { id: string; start: string; end: string; blocked: string[]; map: string; limit: number }[];
}

export async function guess(page: Page, text: string) {
  const box = page.getByRole("combobox").last();
  await box.fill(text);
  await box.press("Enter");
  // Answered once the box is empty again, the game is over, or a refusal is showing. Checked in
  // one go inside the page, because the last guess replaces the box with the result.
  await page.waitForFunction(() => {
    const at = (id: string) => document.querySelector(`[data-testid="${id}"]`);
    const boxes = document.querySelectorAll<HTMLInputElement>('input[role="combobox"]');
    return at("result") || at("problem")?.textContent || [...boxes].at(-1)?.value === "";
  });
}

export async function noViolations(page: Page) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map((v) => `${v.id} ${v.nodes[0]?.html}`)).toEqual([]);
}

export async function nameMyself(page: Page, nickname: string, country: string, button: string) {
  const form = page.locator('form:has(input[autocomplete="nickname"])');
  await form.locator("input").fill(nickname);
  await form.locator("select").selectOption(country);
  await form.getByRole("button", { name: button, exact: true }).click();
}

export async function openGame(page: Page, path: string) {
  const seen = watchGame(page);
  await page.goto(path);
  await expect(page.locator('form:has(input[role="combobox"]) button[type="submit"]').last()).toBeEnabled();
  await expect.poll(() => seen.length).toBeGreaterThan(0);
  const game = seen[0];
  if (!game) throw new Error("no game");
  return game;
}

export const MAIL = process.env.RAHAL_MAIL_URL ?? "http://localhost:8026";

/** Signs in with a fresh address, by the link in the email, and says which address it was. */
export async function signIn(page: Page) {
  const email = `player-${Date.now()}-${Math.round(Math.random() * 1e6)}@example.test`;
  await page.goto("/en/account");
  await page.getByLabel("Your email").fill(email);
  await page.getByRole("button", { name: "Send me a link" }).click();
  let id = "";
  await expect
    .poll(async () => {
      const url = `${MAIL}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`;
      id = (await (await fetch(url)).json()).messages[0]?.ID ?? "";
      return id;
    })
    .not.toBe("");
  const { HTML } = (await (await fetch(`${MAIL}/api/v1/message/${id}`)).json()) as { HTML: string };
  await page.goto(HTML.match(/href="([^"]+)"/)?.[1]?.replaceAll("&amp;", "&") as string);
  await expect(page.getByTestId("signed-in")).toBeVisible();
  return email;
}
