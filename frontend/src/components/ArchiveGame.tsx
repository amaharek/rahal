"use client";

import { useDate } from "@/lib/numbers";
import { withAddress } from "@/lib/withAddress";
import { GameScreen } from "./GameScreen";

export const ArchiveGame = withAddress(({ map, day }: { map: string; day: string }) => {
  const date = useDate();
  const real = /^\d{4}-\d{2}-\d{2}$/.test(day) && !Number.isNaN(Date.parse(day));
  return (
    <GameScreen
      // A made-up day in the address gets the same friendly answer as one without a route.
      request={{ mode: "archive", map, day: real ? day : "1900-01-01" }}
      heading={real && <p className="text-soft">{date(day, { dateStyle: "long" })}</p>}
    />
  );
});
