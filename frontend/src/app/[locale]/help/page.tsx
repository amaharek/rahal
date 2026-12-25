import { getTranslations, setRequestLocale } from "next-intl/server";
import { MarkBadge } from "@/components/GameScreen";
import { type PageProps, titled } from "@/lib/page";
import type { Mark } from "@/lib/types";

export const generateMetadata = titled("nav.help");

/** The worked example: Libya to Iraq. Checked against the real rules in test_engine.py. */
const EXAMPLE: { key: string; mark: Mark }[] = [
  { key: "jordan", mark: "right" },
  { key: "egypt", mark: "on_track" },
  { key: "syria", mark: "close" },
  { key: "afghanistan", mark: "detour" },
  { key: "japan", mark: "off_land" },
  { key: "palestine", mark: "on_track" },
];
const RULES = ["bridges", "points", "pieces", "palestine", "islands", "far", "planned", "disputed"];

export default async function Page({ params }: PageProps) {
  setRequestLocale((await params).locale);
  const t = await getTranslations("help");
  return (
    <article className="prose-page">
      <h1>{t("title")}</h1>
      <p>{t("goal")}</p>

      <h2>{t("exampleTitle")}</h2>
      <p>{t("exampleRoute")}</p>
      <ol className="grid gap-2">
        {EXAMPLE.map(({ key, mark }) => (
          <li key={key} className="card flex items-start gap-3 py-3">
            <MarkBadge mark={mark} />
            <span>{t(`example.${key}`)}</span>
          </li>
        ))}
      </ol>
      <p>{t("anyOrder")}</p>

      <h2>{t("hintsTitle")}</h2>
      <p>{t("hints")}</p>

      <h2>{t("limitTitle")}</h2>
      <p>{t("limit")}</p>

      <h2>{t("bordersTitle")}</h2>
      <ul className="list-disc space-y-2 ps-5">
        {RULES.map((rule) => (
          <li key={rule}>{t(`rules.${rule}`)}</li>
        ))}
      </ul>

      <h2>{t("dayTitle")}</h2>
      <p>{t("day")}</p>
    </article>
  );
}
