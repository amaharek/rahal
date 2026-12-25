"use client";

import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/routing";

/** The pages people open every day, under the thumb. The menu still has every page. */
const TABS = [
  {
    href: "/",
    key: "daily",
    icon: "M6 18 11 8l7 4M4 18a2 2 0 1 0 4 0 2 2 0 1 0-4 0M16 12a2 2 0 1 0 4 0 2 2 0 1 0-4 0",
  },
  {
    href: "/questions",
    key: "questions",
    icon: "M9 9a3 3 0 1 1 4 3c-1 .5-1 1-1 2M12 17.5v.01M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0",
  },
  { href: "/race", key: "race", icon: "M6 21V4M6 5h12l-3 4 3 4H6" },
  { href: "/stats", key: "stats", icon: "M4 4v16h16M8 15l4-5 3 3 5-7" },
] as const;

export function TabBar() {
  const t = useTranslations();
  const path = usePathname();
  return (
    <nav
      aria-label={t("nav.main")}
      data-testid="tabs"
      className="tab-bar border-line border-t bg-card lg:hidden"
    >
      <ul className="mx-auto flex max-w-xl">
        {TABS.map(({ href, key, icon }) => (
          <li key={key} className="min-w-0 flex-1">
            <Link
              href={href}
              aria-current={path === href ? "page" : undefined}
              className="flex min-h-14 flex-col items-center justify-center gap-0.5 px-0.5 font-semibold text-[0.6875rem] text-soft leading-tight [&:lang(ur)]:leading-loose aria-[current]:text-brand"
            >
              <svg
                viewBox="0 0 24 24"
                className="size-6 fill-none stroke-2 stroke-current"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d={icon} />
              </svg>
              <span className="max-w-full truncate">{t(`tabs.${key}`)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
