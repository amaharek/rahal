"use client";

import { useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { type ReactNode, Suspense, useEffect, useRef } from "react";
import { LANGUAGES, type Locale } from "@/i18n/languages";
import { Link, usePathname, useRouter } from "@/i18n/routing";
import { IS_APP } from "@/lib/site";
import { CountingChoice } from "./CountingChoice";
import { PhoneLife } from "./PhoneLife";
import { TabBar } from "./TabBar";

/** The pages people come back for. They fit on one line in every language. */
const PAGES = [
  { href: "/", key: "daily" },
  { href: "/questions", key: "questions" },
  { href: "/race", key: "race" },
  { href: "/stats", key: "stats" },
  { href: "/help", key: "help" },
] as const;
/** Everything else to play, in the menu only. */
const MODES = [
  { href: "/practice", key: "practice" },
  { href: "/archive", key: "archive" },
  { href: "/weekly", key: "weekly" },
  { href: "/maps", key: "maps" },
  { href: "/rankings", key: "rankings" },
] as const;
const ACCOUNT = { href: "/account", key: "account" } as const;
type PageLink = (typeof PAGES)[number] | (typeof MODES)[number] | typeof ACCOUNT;
const SMALL_PAGES = ["settings", "feedback", "privacy"] as const;

export function Shell({ children }: { children: ReactNode }) {
  const t = useTranslations();
  const path = usePathname();
  const menu = useRef<HTMLDetailsElement>(null);

  // biome-ignore lint/correctness/useExhaustiveDependencies: close the menu on every page change
  useEffect(() => {
    if (menu.current) menu.current.open = false;
  }, [path]);

  const link = ({ href, key }: PageLink) => (
    <Link
      key={href}
      href={href}
      aria-current={path === href ? "page" : undefined}
      className="rounded-lg px-2 py-2 font-semibold text-soft xl:px-3 hover:text-ink aria-[current]:bg-tint aria-[current]:text-ink"
    >
      {t(`nav.${key}`)}
    </Link>
  );

  return (
    <div className="flex min-h-[calc(100dvh-var(--edge-top))] flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-card focus:p-3"
      >
        {t("nav.skip")}
      </a>
      <header className="border-line border-b bg-card">
        <div className="mx-auto flex max-w-6xl items-center gap-2 px-4 py-2">
          <Link href="/" className="me-2 font-bold text-brand text-xl">
            {t("app.name")}
          </Link>
          <nav aria-label={t("nav.main")} className="hidden whitespace-nowrap lg:flex">
            {PAGES.map(link)}
          </nav>
          <div className="ms-auto">
            <Suspense>
              <LanguagePicker />
            </Suspense>
          </div>
          <details ref={menu} className="relative">
            <summary className="btn list-none">{t("nav.menu")}</summary>
            <nav
              aria-label={t("nav.menu")}
              className="absolute end-0 z-40 mt-2 flex w-60 flex-col rounded-xl border border-line bg-card p-2 shadow-lg"
            >
              {PAGES.map(link)}
              {link(ACCOUNT)}
              <p className="mt-2 border-line border-t px-2 pt-3 text-sm text-soft xl:px-3">
                {t("nav.modes")}
              </p>
              {MODES.map(link)}
            </nav>
          </details>
        </div>
      </header>
      <main id="main" className="flex-1">
        {children}
      </main>
      <footer className="border-line border-t">
        <nav
          aria-label={t("nav.more")}
          className="mx-auto flex max-w-6xl flex-wrap gap-x-5 px-4 py-3 text-soft"
        >
          {SMALL_PAGES.map((key) => (
            <Link key={key} href={`/${key}`} className="py-2 hover:text-ink hover:underline">
              {t(`nav.${key}`)}
            </Link>
          ))}
        </nav>
      </footer>
      {IS_APP ? (
        <div className="sticky bottom-0 z-20">
          <CountingChoice />
          <TabBar />
          <PhoneLife />
        </div>
      ) : (
        <CountingChoice />
      )}
    </div>
  );
}

function LanguagePicker() {
  const t = useTranslations("nav");
  const locale = useLocale();
  const router = useRouter();
  const path = usePathname();
  const query = useSearchParams().toString();
  return (
    <select
      aria-label={t("language")}
      className="field w-auto"
      value={locale}
      onChange={(e) =>
        router.replace(query ? `${path}?${query}` : path, { locale: e.target.value as Locale })
      }
    >
      {Object.entries(LANGUAGES).map(([code, { name }]) => (
        <option key={code} value={code} lang={code}>
          {name}
        </option>
      ))}
    </select>
  );
}
