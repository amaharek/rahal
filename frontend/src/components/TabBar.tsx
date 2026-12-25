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
    href: "/practice",
    key: "practice",
    icon: "M4 9a8 8 0 0 1 14-3l2 2M20 4v4h-4M20 15a8 8 0 0 1-14 3l-2-2M4 20v-4h4",
  },
  { href: "/race", key: "race", icon: "M6 21V4M6 5h12l-3 4 3 4H6" },
  { href: "/rankings", key: "rankings", icon: "M4 20v-7h5v7M9 20V6h6v14M15 20v-9h5v9M3 20h18" },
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
