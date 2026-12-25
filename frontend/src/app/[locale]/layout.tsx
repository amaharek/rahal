import "@fontsource/ibm-plex-sans-arabic/400.css";
import "@fontsource/ibm-plex-sans-arabic/600.css";
import "@fontsource/ibm-plex-sans-arabic/700.css";
import "@fontsource/noto-nastaliq-urdu/400.css";
import "@fontsource/noto-nastaliq-urdu/700.css";
import "../globals.css";
import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import type { ReactNode } from "react";
import { Shell } from "@/components/Shell";
import { LANGUAGES, locales } from "@/i18n/languages";
import { routing } from "@/i18n/routing";
import { IS_APP } from "@/lib/site";

type Props = { children: ReactNode; params: Promise<{ locale: string }> };

export const generateStaticParams = () => locales.map((locale) => ({ locale }));

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // Lets the page reach the edges of phones with a notch. The header and footer keep clear of it.
  viewportFit: "cover",
  themeColor: "#0d5c5a",
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "app" });
  return {
    title: { default: `${t("name")} · ${t("tagline")}`, template: `%s · ${t("name")}` },
    description: t("description"),
    applicationName: t("name"),
  };
}

/** The apps open a page by its file, /ar/stats.html. Its address is still /ar/stats. */
const ADDRESS = `var l=location;if(l.pathname.endsWith(".html"))history.replaceState(null,"",l.pathname.slice(0,-5)+l.search+l.hash);`;

/** Sets the saved theme before the first paint, so the page never flashes. */
const THEME = `try{var t=localStorage.getItem("rahal.theme");if(!t||t==="auto")t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";document.documentElement.dataset.theme=t}catch(e){}`;

export default async function Layout({ children, params }: Props) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  return (
    <html
      lang={locale}
      dir={LANGUAGES[locale].dir}
      data-app={IS_APP || undefined}
      suppressHydrationWarning
    >
      <body>
        {/* biome-ignore lint/security/noDangerouslySetInnerHtml: a fixed script of our own */}
        <script dangerouslySetInnerHTML={{ __html: IS_APP ? ADDRESS + THEME : THEME }} />
        <NextIntlClientProvider>
          <Shell>{children}</Shell>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
