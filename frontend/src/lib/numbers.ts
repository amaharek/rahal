"use client";

import { useLocale } from "next-intl";
import { useCallback } from "react";
import { usePref } from "./prefs";

/** Egypt and the Gulf mostly write ٤٢, the Maghreb writes 42 (R-29). The phone knows which. */
function deviceDigits(): string {
  const mine = navigator.languages.find((l) => l.toLowerCase().startsWith("ar-"));
  return new Intl.NumberFormat(mine ?? "ar-EG").resolvedOptions().numberingSystem;
}

export function useNumber(): (value: number, signed?: boolean) => string {
  const locale = useLocale();
  const digits = usePref("digits");
  return useCallback(
    (value, signed = false) => {
      let system = "latn";
      if (locale === "ar" && digits) system = digits === "auto" ? deviceDigits() : digits;
      if (locale === "fa") system = "arabext";
      return new Intl.NumberFormat(locale, {
        numberingSystem: system,
        signDisplay: signed ? "always" : "auto",
      }).format(value);
    },
    [locale, digits],
  );
}
