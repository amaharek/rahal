"use client";

import { withAddress } from "@/lib/withAddress";
import { GameScreen } from "./GameScreen";

export const MapGame = withAddress(({ map }: { map: string }) => (
  <GameScreen request={{ mode: "daily", map }} />
));
