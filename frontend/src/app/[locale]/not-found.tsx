import { useTranslations } from "next-intl";
import { Link } from "@/i18n/routing";

export default function NotFound() {
  const t = useTranslations("errors");
  return (
    <div className="page space-y-4">
      <h1 className="font-bold text-2xl">{t("no_page")}</h1>
      <Link href="/" className="btn-main">
        {t("home")}
      </Link>
    </div>
  );
}
