import { setRequestLocale } from "next-intl/server";
import { RaceRoom } from "@/components/RaceRoom";
import { onePage, type PageProps, titled } from "@/lib/page";

export const generateStaticParams = onePage({ code: "_" });
export const generateMetadata = titled("nav.race");

/** A private room: /race/K7QM2P */
export default async function Page({ params }: PageProps<{ code: string }>) {
  const { locale, code } = await params;
  setRequestLocale(locale);
  return <RaceRoom code={code} />;
}
