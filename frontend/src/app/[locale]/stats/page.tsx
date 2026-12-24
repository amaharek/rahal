import { setRequestLocale } from "next-intl/server";
import { StatsView } from "@/components/StatsView";
import { type PageProps, titled } from "@/lib/page";

export const generateMetadata = titled("nav.stats");

export default async function Page({ params }: PageProps) {
  setRequestLocale((await params).locale);
  return <StatsView />;
}
