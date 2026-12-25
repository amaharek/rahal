import { setRequestLocale } from "next-intl/server";
import { ChallengePage } from "@/components/Challenge";
import { onePage, type PageProps, titled } from "@/lib/page";

export const generateStaticParams = onePage({ code: "_" });
export const generateMetadata = titled("challenge.title");

/** A friend's challenge: /c/AB12CD34 */
export default async function Page({ params }: PageProps<{ code: string }>) {
  const { locale, code } = await params;
  setRequestLocale(locale);
  return <ChallengePage code={code} />;
}
