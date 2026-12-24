"use client";

import { useTranslations } from "next-intl";

export default function ErrorPage({ reset }: { reset: () => void }) {
  const t = useTranslations("errors");
  return (
    <div className="page space-y-4" role="alert">
      <h1 className="font-bold text-2xl">{t("unexpected")}</h1>
      <button type="button" className="btn-main" onClick={reset}>
        {t("retry")}
      </button>
    </div>
  );
}
