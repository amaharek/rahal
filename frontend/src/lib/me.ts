"use client";

import { useEffect, useState } from "react";
import { api } from "./api";
import type { Me } from "./types";

/** Who is playing on this device, and a way to put a newer answer in place. */
export function useMe(): [Me | null, (me: Me) => void] {
  const [me, setMe] = useState<Me | null>(null);
  useEffect(() => {
    api<Me>("/me").then(setMe, () => {});
  }, []);
  return [me, setMe];
}
