import { setRequestLocale } from "next-intl/server";
import { GameScreen } from "@/components/GameScreen";
import type { PageProps } from "@/lib/page";

export default async function Page({ params }: PageProps) {
  setRequestLocale((await params).locale);
  return <GameScreen request={{ mode: "daily", map: "world" }} />;
}
