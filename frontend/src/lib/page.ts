import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import type { Locale } from "@/i18n/languages";
import { IS_APP } from "./site";

export type PageProps<Extra = object> = { params: Promise<{ locale: Locale } & Extra> };

/** Gives a page its translated title. */
export const titled =
  (key: string) =>
  async ({ params }: PageProps): Promise<Metadata> => {
    const t = await getTranslations({ locale: (await params).locale });
    return { title: t(key) };
  };

/** The apps hold one file for every code (lib/address.ts). The website makes these pages on request. */
export const onePage = <Parts extends object>(parts: Parts) => (IS_APP ? () => [parts] : undefined);
