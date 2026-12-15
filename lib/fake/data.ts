// Demo data for the landing page.
import { HR, MIN, type Pass } from "@/lib/types";

/** The landing page's hero pass, with times relative to `now`. */
export const demoPass = (now: number): Pass => ({
  id: "demo", agent: "Copy assistant", folder: "q4-brief", folderName: "Q4 brief", access: "look_add",
  issuedBy: "Mina Okafor", issuedAt: now - 2 * HR, expiresAt: now + 6 * HR + 12 * MIN, status: "active",
  keyId: "005f3c9a1e7b0000000000a94", runner: "JetBrains Air",
});
