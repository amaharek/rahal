import { createNavigation } from "next-intl/navigation";
import { defineRouting } from "next-intl/routing";
import type { ComponentProps } from "react";
import { insideApp } from "@/lib/address";
import { IS_APP } from "@/lib/site";
import { locales } from "./languages";

export const routing = defineRouting({
  locales,
  defaultLocale: "ar",
  // Links without a language, such as shared ones, open in the reader's own language.
  localePrefix: "always",
});

const web = createNavigation(routing);

type LinkProps = Omit<ComponentProps<typeof web.Link>, "href"> & { href: string };
type Router = ReturnType<typeof web.useRouter>;

export const usePathname = web.usePathname;

/** Links and moves use the website's addresses everywhere. The apps translate them here. */
export const Link = IS_APP
  ? ({ href, ...rest }: LinkProps) => <web.Link href={insideApp(href)} {...rest} />
  : (web.Link as (props: LinkProps) => React.ReactNode);

export const useRouter: () => Router = IS_APP
  ? () => {
      const router = web.useRouter();
      return {
        ...router,
        push: (href, options) => router.push(insideApp(String(href)), options),
        replace: (href, options) => router.replace(insideApp(String(href)), options),
      };
    }
  : web.useRouter;
