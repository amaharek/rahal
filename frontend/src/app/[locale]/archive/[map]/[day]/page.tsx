import { setRequestLocale } from "next-intl/server";
import { ArchiveGame } from "@/components/ArchiveGame";
import type { PageProps } from "@/lib/page";

/** A past daily: /archive/world/2026-12-04 */
export default async function Page({ params }: PageProps<{ map: string; day: string }>) {
  const { locale, map, day } = await params;
  setRequestLocale(locale);
  return <ArchiveGame map={map} day={day} />;
}
