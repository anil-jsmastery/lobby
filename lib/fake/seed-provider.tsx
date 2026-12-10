"use client";

import type { ReactNode } from "react";
import { SeedContext } from "./store";

export function SeedProvider({ now, children }: { now: number; children: ReactNode }) {
  return <SeedContext.Provider value={now}>{children}</SeedContext.Provider>;
}
