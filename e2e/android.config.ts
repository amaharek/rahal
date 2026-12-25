import { defineConfig } from "@playwright/test";

/** Drives the installed Android app on a connected phone or emulator: `make android` first. */
export default defineConfig({
  testDir: "android",
  // One phone, so one test at a time.
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 45_000,
  expect: { timeout: 10_000 },
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "line",
  use: { actionTimeout: 10_000 },
});
