/** Everything that talks to the phone itself. Only the apps load this file (lib/phone.ts). */
import { App } from "@capacitor/app";
import { Capacitor, SystemBars, SystemBarsStyle } from "@capacitor/core";
import { Haptics, ImpactStyle, NotificationType } from "@capacitor/haptics";
import { LocalNotifications } from "@capacitor/local-notifications";
import { Preferences } from "@capacitor/preferences";
import { Share } from "@capacitor/share";
import { SplashScreen } from "@capacitor/splash-screen";

// Android can send the answer to a page's first question to the page before it, where it is lost
// (https://github.com/ionic-team/capacitor/issues/8616). So first ask something nobody waits for.
if (Capacitor.getPlatform() === "android") App.getState();

const KEY = "player";
const PREFS = "prefs";
const REMINDER = 1;
const CHANNEL = "daily";

export const loadKey = async () => (await Preferences.get({ key: KEY })).value ?? "";
export const saveKey = (value: string) =>
  value ? Preferences.set({ key: KEY, value }) : Preferences.remove({ key: KEY });

/** A second copy of the choices on this phone. scripts/app-start.mjs reads it back. */
export const savePrefs = (value: string) => Preferences.set({ key: PREFS, value });

export type Buzz = "right" | "wrong" | "won" | "lost";

export function buzz(kind: Buzz) {
  if (kind === "won") return Haptics.notification({ type: NotificationType.Success });
  if (kind === "lost") return Haptics.notification({ type: NotificationType.Error });
  return Haptics.impact({ style: kind === "right" ? ImpactStyle.Light : ImpactStyle.Heavy });
}

export const share = (text: string) => Share.share({ text });

export const mayNotify = async () =>
  (await LocalNotifications.checkPermissions()).display === "granted";

export type ReminderText = { title: string; body: string; channel: string };

/** Asks for permission if needed. Answers false if the player said no. */
export async function remind(at: string, text: ReminderText): Promise<boolean> {
  if ((await LocalNotifications.requestPermissions()).display !== "granted") return false;
  if (Capacitor.getPlatform() === "android") {
    await LocalNotifications.createChannel({ id: CHANNEL, name: text.channel, importance: 3 });
  }
  const [hour = 9, minute = 0] = at.split(":").map(Number);
  await LocalNotifications.schedule({
    notifications: [
      {
        id: REMINDER,
        title: text.title,
        body: text.body,
        channelId: CHANNEL,
        // By the phone's own clock, wherever the player travels.
        schedule: { on: { hour, minute }, allowWhileIdle: true },
        isExactNotification: false,
      },
    ],
  });
  return true;
}

export const stopReminding = () => LocalNotifications.cancel({ notifications: [{ id: REMINDER }] });

/** Follows links and notifications into the app, and gives Android's back button a job. */
export function listen({ open, back }: { open: (link: string) => void; back: () => boolean }) {
  const all = [
    App.addListener("appUrlOpen", ({ url }) => open(url)),
    LocalNotifications.addListener("localNotificationActionPerformed", () => open("")),
    App.addListener("backButton", ({ canGoBack }) => {
      if (back()) return;
      if (canGoBack) history.back();
      else App.minimizeApp();
    }),
  ];
  return () => {
    for (const one of all) one.then((handle) => handle.remove());
  };
}

export const showBars = (dark: boolean) =>
  SystemBars.setStyle({ style: dark ? SystemBarsStyle.Dark : SystemBarsStyle.Light });

export const ready = () => SplashScreen.hide();
