"use client";

import { useState } from "react";
import { demoPass } from "@/lib/fake/data";
import { useUi } from "@/lib/store";
import { PassBadge } from "./pass-badge";

/** The landing page's live pass: the Copy assistant's Look & add pass. */
export function HeroBadge() {
  const ui = useUi();
  // Built once per page load, so the time bar runs down from the request time.
  const [p] = useState(() => (ui ? demoPass(ui.now) : null));
  return p && ui ? <PassBadge p={p} now={ui.now} big /> : null;
}
