"use client";

import { useUi } from "@/lib/store";

export function Toast() {
  const t = useUi()?.toast;
  return (
    <div className={`toast${t ? " show" : ""}`} role="status" aria-live="polite">
      {t?.msg}
    </div>
  );
}
