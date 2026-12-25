"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { useDays, useNumber } from "@/lib/numbers";

type Props = {
  until: string;
  onDone: () => void;
  /** What is coming. Without these, it is the next route. */
  label?: string;
  ready?: string;
};

export function Countdown({ until, onDone, label, ready }: Props) {
  const t = useTranslations("result");
  const n = useNumber();
  const writeDays = useDays();
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setLeft(Math.max(0, Math.ceil((Date.parse(until) - Date.now()) / 1000)));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [until]);

  if (left === null) return null;
  if (left === 0) {
    return (
      <button type="button" className="btn-main" onClick={onDone}>
        {ready ?? t("nextReady")}
      </button>
    );
  }
  const days = Math.floor(left / 86_400);
  const two = (value: number) => (value < 10 ? n(0) : "") + n(value);
  return (
    <p className="text-soft">
      {label ?? t("next")} {days > 0 && <strong className="text-ink">{writeDays(days)} · </strong>}
      <bdi dir="ltr" className="font-bold text-ink tabular-nums">
        {two(Math.floor(left / 3600) % 24)}:{two(Math.floor(left / 60) % 60)}:{two(left % 60)}
      </bdi>
    </p>
  );
}
