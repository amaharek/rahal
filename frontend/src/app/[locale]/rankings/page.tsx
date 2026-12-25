import { setRequestLocale } from "next-intl/server";
import { RankingView } from "@/components/RankingView";
import { type PageProps, titled } from "@/lib/page";

export const generateMetadata = titled("nav.rankings");

export default async function Page({ params }: PageProps) {
  setRequestLocale((await params).locale);
  return <RankingView />;
}
