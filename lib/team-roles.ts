"use client";

import { useAuth } from "@clerk/nextjs";
import { PASS_ADMIN } from "@/lib/pass-admin";

/** True when the signed-in person is an admin of the active team. */
export function useCanManagePasses() {
  const { has } = useAuth();
  return has?.(PASS_ADMIN) ?? false;
}
