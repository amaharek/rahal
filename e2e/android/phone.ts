import { execFileSync } from "node:child_process";
import { homedir } from "node:os";
import { type AndroidDevice, _android } from "playwright";
import { test as base, expect, type Page } from "@playwright/test";

const APP = "app.rahal.game";
const PORT = `tcp:${new URL(process.env.RAHAL_URL ?? "http://localhost:8088").port}`;
const adb = (...what: string[]) =>
  execFileSync(
    `${process.env.ANDROID_HOME ?? `${homedir()}/Library/Android/sdk`}/platform-tools/adb`,
    what,
  );

/** The installed app, as a person holding the phone would find it. */
export class Phone {
  constructor(readonly device: AndroidDevice) {}

  async shell(command: string): Promise<string> {
    return (await this.device.shell(command)).toString().trim();
  }

  /** The page on screen. It is a new one every time the app starts. */
  async page(): Promise<Page> {
    const page = await (await this.device.webView({ pkg: APP })).page();
    page.setDefaultTimeout(10_000);
    // The first file only finds the right page and language.
    await page.waitForURL(/^http:\/\/localhost\/[a-z]{2}(\/|\?|$)/);
    return page;
  }

  /** Opens the app, by its icon or by a link. */
  async open(link = ""): Promise<Page> {
    const how = link
      ? `-a android.intent.action.VIEW -c android.intent.category.BROWSABLE -d '${link}' -p ${APP}`
      : `-n ${APP}/.MainActivity`;
    expect(await this.shell(`am start -W ${how}`)).toContain("Status: ok");
    return this.page();
  }

  /** The phone reaches the test server over its cable. */
  unplug = () => adb("reverse", "--remove", PORT);
  plugIn = () => adb("reverse", PORT, PORT);

  /** How many alarms Android holds for the app. */
  alarms = async () =>
    Number(await this.shell("dumpsys alarm | grep -c 'Alarm{.* app.rahal.game}'"));

  /** Stops the app for good. Even a quick person needs a second to get there. */
  async close(): Promise<void> {
    await new Promise((done) => setTimeout(done, 1000));
    await this.shell(`am force-stop ${APP}`);
  }
  back = () => this.shell("input keyevent KEYCODE_BACK");
  front = () => this.shell("dumpsys activity activities | grep -m1 topResumedActivity");
}

export const test = base.extend<{ phone: Phone }>({
  // biome-ignore lint/correctness/noEmptyPattern: Playwright needs the braces
  phone: async ({}, use) => {
    const [device] = await _android.devices();
    if (!device) throw new Error("No phone or emulator is connected. Run make android first.");
    const phone = new Phone(device);
    phone.plugIn();
    // As if it had just been installed.
    await phone.shell(`pm clear ${APP}`);
    await use(phone);
    await phone.close();
    await device.close();
  },
});
export { expect };
