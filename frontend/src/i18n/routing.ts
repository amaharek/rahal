import { createNavigation } from "next-intl/navigation";
import { defineRouting } from "next-intl/routing";

import { locales } from "./languages";

export const routing = defineRouting({
  locales,
  defaultLocale: "ar",
  // Links without a language, such as shared ones, open in the reader's own language.
  localePrefix: "always",
});

export const { Link, usePathname, useRouter } = createNavigation(routing);
