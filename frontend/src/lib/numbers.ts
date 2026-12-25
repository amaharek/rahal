"use client";

import { useLocale } from "next-intl";
import { useCallback } from "react";
import { usePref } from "./prefs";
import { isolate } from "./share";

/** Egypt and the Gulf mostly write ٤٢, the Maghreb writes 42 (R-29). The phone knows which. */
function deviceDigits(): string {
  const mine = navigator.languages.find((l) => l.toLowerCase().startsWith("ar-"));
  return new Intl.NumberFormat(mine ?? "ar-EG").resolvedOptions().numberingSystem;
}

function useDigits(): string {
  const locale = useLocale();
  const digits = usePref("digits");
  if (locale === "fa") return "arabext";
  if (locale !== "ar" || !digits) return "latn";
  return digits === "auto" ? deviceDigits() : digits;
}

export function useNumber(): (value: number, signed?: boolean) => string {
  const locale = useLocale();
  const numberingSystem = useDigits();
  return useCallback(
    (value, signed = false) =>
      new Intl.NumberFormat(locale, {
        numberingSystem,
        signDisplay: signed ? "always" : "auto",
      }).format(value),
    [locale, numberingSystem],
  );
}

/** Solving time as minutes and seconds, such as 2:05. */
export function useClock(): (seconds: number) => string {
  const n = useNumber();
  return (seconds) => {
    const [hours, rest] = [Math.floor(seconds / 3600), seconds % 3600];
    const two = (value: number) => (value < 10 ? n(0) : "") + n(value);
    const minutes = Math.floor(rest / 60);
    const tail = `${hours ? two(minutes) : n(minutes)}:${two(rest % 60)}`;
    return isolate(hours ? `${n(hours)}:${tail}` : tail);
  };
}

/** "3 days", with the right word form in every language. */
export function useDays(): (count: number) => string {
  const locale = useLocale();
  const numberingSystem = useDigits();
  return (count) =>
    new Intl.NumberFormat(locale, {
      numberingSystem,
      style: "unit",
      unit: "day",
      unitDisplay: "long",
    }).format(count);
}

/** Writes a day such as "2026-12-24" the way the reader does, always in the same calendar. */
export function useDate(): (day: string, options: Intl.DateTimeFormatOptions) => string {
  const locale = useLocale();
  const numberingSystem = useDigits();
  return useCallback(
    (day, options) =>
      new Intl.DateTimeFormat(locale, {
        calendar: "gregory",
        numberingSystem,
        timeZone: "UTC",
        ...options,
      }).format(new Date(`${day}T00:00:00Z`)),
    [locale, numberingSystem],
  );
}
