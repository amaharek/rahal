import { getTranslations, setRequestLocale } from "next-intl/server";
import { CountingSetting } from "@/components/SettingsForm";
import { type PageProps, titled } from "@/lib/page";
import { IS_APP } from "@/lib/site";

export const generateMetadata = titled("nav.privacy");

export default async function Page({ params }: PageProps) {
  setRequestLocale((await params).locale);
  const t = await getTranslations("privacy");
  return (
    <article className="prose-page">
      <h1>{t("title")}</h1>
      {["games", "age", "account", "others", "counting", "never", "data"].map((key) => (
        <section key={key}>
          <h2>{t(`${key}Title`)}</h2>
          <p>{t(key === "games" && IS_APP ? "gamesApp" : key)}</p>
        </section>
      ))}
      <CountingSetting />
    </article>
  );
}
