import { setRequestLocale } from "next-intl/server";
import { GameScreen } from "@/components/GameScreen";
import type { PageProps } from "@/lib/page";

/** A map's own daily route: /play/egypt */
export default async function Page({ params }: PageProps<{ map: string }>) {
  const { locale, map } = await params;
  setRequestLocale(locale);
  return <GameScreen request={{ mode: "daily", map }} />;
}
