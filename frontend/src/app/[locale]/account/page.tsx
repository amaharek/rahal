import { setRequestLocale } from "next-intl/server";
import { AccountView } from "@/components/AccountView";
import { type PageProps, titled } from "@/lib/page";

export const generateMetadata = titled("nav.account");

export default async function Page({ params }: PageProps) {
  setRequestLocale((await params).locale);
  return <AccountView />;
}
