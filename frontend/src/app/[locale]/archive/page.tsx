import { setRequestLocale } from "next-intl/server";
import { ArchiveView } from "@/components/ArchiveView";
import { type PageProps, titled } from "@/lib/page";

export const generateMetadata = titled("nav.archive");

export default async function Page({ params }: PageProps) {
  setRequestLocale((await params).locale);
  return <ArchiveView />;
}
