import { existsSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { fromLink, insideApp } from "./address";

describe("addresses inside the apps", () => {
  it("moves codes into the query", () => {
    expect(insideApp("/race/K7QM2P")).toBe("/race/_?code=K7QM2P");
    expect(insideApp("/archive/world/2026-12-04")).toBe("/archive/_/_?map=world&day=2026-12-04");
    expect(insideApp("/r/egypt/EG-C-EG-ASN?avoid=EG-GZ")).toBe(
      "/r/_/_?map=egypt&route=EG-C-EG-ASN&avoid=EG-GZ",
    );
  });
  it("keeps the code when only the language changes", () => {
    expect(insideApp("/race/_?code=K7QM2P")).toBe("/race/_?code=K7QM2P");
  });
  it("leaves every other address alone", () => {
    for (const path of ["/", "/race", "/archive?map=egypt", "/stats"]) {
      expect(insideApp(path)).toBe(path);
    }
  });
});

describe("links that open the app", () => {
  const page = (link: string) => fromLink(link, ["ar", "en"]);
  it("finds the page, whatever the link starts with", () => {
    expect(page("https://rahal.example/c/AB12CD34")).toBe("/c/AB12CD34");
    expect(page("http://localhost:8088/en/race/K7QM2P")).toBe("/race/K7QM2P");
    expect(page("rahal://race/K7QM2P")).toBe("/race/K7QM2P");
    expect(page("rahal://rankings")).toBe("/rankings");
    expect(page("rahal://questions")).toBe("/questions");
    expect(page("https://rahal.example/r/world/ESP-AUT?avoid=DEU#x")).toBe(
      "/r/world/ESP-AUT?avoid=DEU",
    );
  });
  it("knows every page we have", () => {
    const folders = readdirSync("src/app/[locale]", { withFileTypes: true });
    for (const { name } of folders.filter((f) => f.isDirectory() && !f.name.startsWith("["))) {
      if (existsSync(`src/app/[locale]/${name}/page.tsx`)) {
        expect(page(`rahal://${name}`)).toBe(`/${name}`);
      }
    }
  });
  it("goes home for anything else", () => {
    const odd = ["https://rahal.example", "rahal://", "rahal:////evil.example/x", "nonsense", ""];
    for (const link of [...odd, "https://rahal.example/api/me", "rahal://c/a/b/c"]) {
      expect(page(link)).toBe("/");
    }
  });
});
