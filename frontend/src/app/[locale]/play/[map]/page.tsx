import { setRequestLocale } from "next-intl/server";
import { MapGame } from "@/components/MapGame";
import { onePage, type PageProps } from "@/lib/page";

export const generateStaticParams = onePage({ map: "_" });

/** A map's own daily route: /play/egypt */
export default async function Page({ params }: PageProps<{ map: string }>) {
  const { locale, map } = await params;
  setRequestLocale(locale);
  return <MapGame map={map} />;
}
