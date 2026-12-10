"use client";

import { useLobby } from "@/lib/fake/store";

export function Toast() {
  const t = useLobby()?.toast;
  return (
    <div className={`toast${t ? " show" : ""}`} role="status" aria-live="polite">
      {t?.msg}
    </div>
  );
}
