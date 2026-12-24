import { setRequestLocale } from "next-intl/server";
import { SharedRoute } from "@/components/SharedRoute";
import type { PageProps } from "@/lib/page";

/** A route someone sent: /r/world/ESP-AUT?avoid=DEU */
export default async function Page({ params }: PageProps<{ map: string; route: string }>) {
  const { locale, map, route } = await params;
  setRequestLocale(locale);
  return <SharedRoute map={map} route={decodeURIComponent(route)} />;
}
