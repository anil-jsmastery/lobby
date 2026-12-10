"use client";

import { useLobby } from "@/lib/fake/store";
import { PassBadge } from "./pass-badge";

/** The landing page's live pass: the Copy assistant's Look & add pass. */
export function HeroBadge() {
  const s = useLobby();
  const p = s?.passes.find((x) => x.id === "p2");
  return p && s ? <PassBadge p={p} now={s.now} big /> : null;
}
