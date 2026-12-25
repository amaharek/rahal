"use client";

import { useLocale } from "next-intl";
import { useEffect, useRef } from "react";
import { locales } from "@/i18n/languages";
import { useRouter } from "@/i18n/routing";
import { fromLink } from "@/lib/address";
import { phone } from "@/lib/phone";
import { readPref, setPref, usePref } from "@/lib/prefs";
import { useReminderText } from "./Reminder";

/** Ties the app to the phone: links, the back button, the bars at the edges and the language. */
export function PhoneLife() {
  const locale = useLocale();
  const router = useRouter();
  const theme = usePref("theme");
  const text = useReminderText();
  const now = useRef({ router, text });
  now.current = { router, text };

  useEffect(() => {
    let stop: (() => void) | undefined;
    let gone = false;
    phone?.use(async (native) => {
      if (gone) return;
      stop = native.listen({
        open: (link) => now.current.router.push(fromLink(link, locales)),
        back: closeMenu,
      });
      await native.ready();
    });
    return () => {
      gone = true;
      stop?.();
    };
  }, []);

  useEffect(() => {
    if (readPref("lang") !== locale) setPref("lang", locale);
    // Android drops the reminder when the app is stopped or updated, and one that was set in
    // another language would keep speaking it. So set it again every time.
    const at = readPref("reminder");
    if (!at) return;
    phone?.use(async (native) => {
      if (await native.mayNotify()) await native.remind(at, now.current.text);
    });
  }, [locale]);

  useEffect(() => {
    if (theme === undefined) return;
    const system = matchMedia("(prefers-color-scheme: dark)");
    const show = () => {
      const dark = theme === "auto" ? system.matches : theme === "dark";
      if (theme === "auto") document.documentElement.dataset.theme = dark ? "dark" : "light";
      phone?.use((native) => native.showBars(dark));
    };
    show();
    system.addEventListener("change", show);
    return () => system.removeEventListener("change", show);
  }, [theme]);

  useEffect(watchKeyboard, []);

  return null;
}

/**
 * Marks the page while the on-screen keyboard is open, which makes the window shorter. Focus says
 * it too early: the tabs would come back under a finger that is on its way to a button.
 */
function watchKeyboard() {
  let [width, tallest] = [0, 0];
  const measure = () => {
    if (window.innerWidth !== width) [width, tallest] = [window.innerWidth, 0];
    tallest = Math.max(tallest, window.innerHeight);
    const open = tallest - window.innerHeight > 150;
    document.documentElement.toggleAttribute("data-keyboard", open);
  };
  measure();
  window.addEventListener("resize", measure);
  return () => window.removeEventListener("resize", measure);
}

/** The back button closes an open menu before it leaves the page, as people expect. */
function closeMenu(): boolean {
  const menu = document.querySelector<HTMLDetailsElement>("header details[open]");
  if (menu) menu.open = false;
  return menu !== null;
}
