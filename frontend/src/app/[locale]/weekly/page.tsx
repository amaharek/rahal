import { setRequestLocale } from "next-intl/server";
import { GameScreen } from "@/components/GameScreen";
import { type PageProps, titled } from "@/lib/page";

export const generateMetadata = titled("nav.weekly");

export default async function Page({ params }: PageProps) {
  setRequestLocale((await params).locale);
  return <GameScreen request={{ mode: "weekly" }} />;
}
