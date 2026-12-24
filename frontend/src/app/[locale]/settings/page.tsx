import { setRequestLocale } from "next-intl/server";
import { SettingsForm } from "@/components/SettingsForm";
import { type PageProps, titled } from "@/lib/page";

export const generateMetadata = titled("nav.settings");

export default async function Page({ params }: PageProps) {
  setRequestLocale((await params).locale);
  return <SettingsForm />;
}
