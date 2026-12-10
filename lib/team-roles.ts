"use client";

import { useAuth } from "@clerk/nextjs";

/**
 * Who on a team may issue and void passes. Clerk holds the roles; this is the
 * only place that names the one that can. Every other member can look.
 */
export const PASS_ADMIN = { role: "org:admin" } as const;

/** True when the signed-in person is an admin of the active team. */
export function useCanManagePasses() {
  const { has } = useAuth();
  return has?.(PASS_ADMIN) ?? false;
}
