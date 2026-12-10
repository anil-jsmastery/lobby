// Demo data for the landing page, and plans until they come from Clerk.
import { HR, MIN, type Pass } from "@/lib/types";

export type PlanId = "free" | "team" | "business";

export const PLANS: { id: PlanId; name: string; price: string; per: string; quotaGB: number; lines: string[] }[] = [
  { id: "free", name: "Free", price: "$0", per: "per team", quotaGB: 10, lines: ["10 GB of storage", "3 active passes", "Look passes only", "Passes up to 1 day"] },
  { id: "team", name: "Team", price: "$12", per: "per month", quotaGB: 1000, lines: ["1 TB of storage", "25 active passes", "Look and Look & add passes", "Passes up to 7 days"] },
  { id: "business", name: "Business", price: "$40", per: "per month", quotaGB: 5000, lines: ["5 TB of storage", "Unlimited passes", "Look and Look & add passes", "Passes up to 30 days"] },
];

/** The landing page's hero pass, with times relative to `now`. */
export const demoPass = (now: number): Pass => ({
  id: "demo", agent: "Copy assistant", folder: "q4-brief", folderName: "Q4 brief", access: "look_add",
  issuedBy: "Mina Okafor", issuedAt: now - 2 * HR, expiresAt: now + 6 * HR + 12 * MIN, status: "active",
  keyId: "005f3c9a1e7b0000000000a94", runner: "JetBrains Air",
});
