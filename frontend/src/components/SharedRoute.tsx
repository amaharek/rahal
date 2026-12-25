"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useMemo } from "react";
import { withAddress } from "@/lib/withAddress";
import { GameScreen } from "./GameScreen";

/** Regional ids contain a dash of their own (EG-C-EG-ASN), so the middle dash is the divider. */
function splitRoute(route: string): [string, string] {
  const parts = route.split("-");
  const half = parts.length / 2;
  return [parts.slice(0, half).join("-"), parts.slice(half).join("-")];
}

type Props = { map: string; route: string };

function Inner({ map, route }: Props) {
  const avoid = useSearchParams().get("avoid");
  const request = useMemo(() => {
    const [start, end] = splitRoute(route);
    return { mode: "shared", map, start, end, blocked: avoid ? avoid.split(",") : [] };
  }, [map, route, avoid]);
  return <GameScreen request={request} />;
}

export const SharedRoute = withAddress((props: Props) => (
  <Suspense>
    <Inner {...props} />
  </Suspense>
));
