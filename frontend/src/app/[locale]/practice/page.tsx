import { setRequestLocale } from "next-intl/server";
import { PracticeView } from "@/components/PracticeView";
import { type PageProps, titled } from "@/lib/page";

export const generateMetadata = titled("nav.practice");

export default async function Page({ params }: PageProps) {
  setRequestLocale((await params).locale);
  return <PracticeView />;
}
