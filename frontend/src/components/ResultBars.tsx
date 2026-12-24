"use client";

import { useTranslations } from "next-intl";
import { useNumber } from "@/lib/numbers";
import type { Bucket } from "@/lib/types";

/** One bar for each way a game can end, split by whether hints were used. */
export function ResultBars({ results, mine }: { results: Bucket[]; mine?: string }) {
  const t = useTranslations("stats");
  const n = useNumber();
  const most = Math.max(1, ...results.map((r) => r.clean + r.hinted));
  const label = (key: string) => {
    if (key === "perfect") return t("perfect");
    if (key === "failed") return t("failed");
    return n(Number(key), true);
  };
  return (
    <div>
      <table className="w-full">
        <thead className="sr-only">
          <tr>
            <th scope="col">{t("result")}</th>
            <th scope="col">{t("clean")}</th>
            <th scope="col">{t("hinted")}</th>
          </tr>
        </thead>
        <tbody>
          {results.map((r) => (
            <tr key={r.key} aria-current={mine === r.key || undefined}>
              <th
                scope="row"
                className={`w-24 py-1 pe-3 text-start ${mine === r.key ? "font-bold" : "font-normal"}`}
              >
                {label(r.key)}
              </th>
              <td colSpan={2} className="py-1">
                <div className="flex items-center gap-0.5">
                  <Bar share={r.clean / most} className="bg-brand" />
                  <Bar share={r.hinted / most} className="bg-ends" />
                  <span className="ps-2 text-sm">
                    <span className="sr-only">
                      {t("clean")} {n(r.clean)}, {t("hinted")} {n(r.hinted)}
                    </span>
                    <span aria-hidden>{n(r.clean + r.hinted)}</span>
                  </span>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 flex gap-4 text-sm text-soft" aria-hidden>
        <span className="flex items-center gap-1.5">
          <i className="size-3 rounded-sm bg-brand" /> {t("clean")}
        </span>
        <span className="flex items-center gap-1.5">
          <i className="size-3 rounded-sm bg-ends" /> {t("hinted")}
        </span>
      </p>
    </div>
  );
}

const Bar = ({ share, className }: { share: number; className: string }) =>
  share > 0 ? (
    <span className={`h-5 min-w-1.5 rounded-sm ${className}`} style={{ width: `${share * 80}%` }} />
  ) : null;
