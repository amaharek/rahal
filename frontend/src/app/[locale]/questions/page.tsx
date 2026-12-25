import { setRequestLocale } from "next-intl/server";
import { QuestionsView } from "@/components/QuestionsView";
import { type PageProps, titled } from "@/lib/page";

export const generateMetadata = titled("nav.questions");

export default async function Page({ params }: PageProps) {
  setRequestLocale((await params).locale);
  return <QuestionsView />;
}
