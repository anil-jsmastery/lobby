"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** How often an open team screen reads the database again. */
const EVERY_MS = 10_000;

/**
 * Re-reads the team's data while the tab is in view, so the drive and logbook keep up
 * with teammates and with what a folder sync found.
 */
export function LiveRefresh() {
  const router = useRouter();
  useEffect(() => {
    const tick = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    const timer = setInterval(tick, EVERY_MS);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [router]);
  return null;
}
