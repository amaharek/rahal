import { setRequestLocale } from "next-intl/server";
import { Suspense } from "react";
import { FeedbackForm } from "@/components/FeedbackForm";
import { type PageProps, titled } from "@/lib/page";

export const generateMetadata = titled("nav.feedback");

export default async function Page({ params }: PageProps) {
  setRequestLocale((await params).locale);
  return (
    // What it is about comes from the address, which only the browser knows.
    <Suspense>
      <FeedbackForm />
    </Suspense>
  );
}
