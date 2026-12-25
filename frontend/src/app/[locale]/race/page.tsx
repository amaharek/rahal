import { setRequestLocale } from "next-intl/server";
import { RaceStart } from "@/components/RaceStart";
import { type PageProps, titled } from "@/lib/page";

export const generateMetadata = titled("nav.race");

export default async function Page({ params }: PageProps) {
  setRequestLocale((await params).locale);
  return <RaceStart />;
}
