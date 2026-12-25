"use client";

import { useSearchParams } from "next/navigation";
import { type ComponentType, Suspense } from "react";
import { IS_APP } from "./site";

/** Gives a screen the parts of its address. Inside the apps they are in the query. */
export function withAddress<Parts extends Record<string, string>>(Screen: ComponentType<Parts>) {
  if (!IS_APP) return Screen;
  function FromQuery(empty: Parts) {
    const query = useSearchParams();
    const names = Object.keys(empty);
    const parts = Object.fromEntries(names.map((name) => [name, query.get(name) ?? ""])) as Parts;
    return <Screen key={Object.values(parts).join("/")} {...parts} />;
  }
  return (empty: Parts) => (
    <Suspense>
      <FromQuery {...empty} />
    </Suspense>
  );
}
