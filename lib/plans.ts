// The only place that says what each plan allows. Which plan a team is on comes only
// from Clerk (planFor), never from our database. The server enforces these limits.
import { ACCESS, type Access } from "@/lib/pass-rules";
import { formatQuota } from "@/lib/format";
import { DAY, DURATIONS } from "@/lib/types";

export type PlanId = "free" | "team" | "business";

export type Plan = {
  id: PlanId;
  /** The plan's slug in Clerk Billing (organization plans). */
  clerkSlug: string;
  name: string;
  /** For display. Clerk's checkout charges the price set in Clerk. */
  price: string;
  per: string;
  storageGB: number;
  /** Passes active at once. null means unlimited. */
  activePasses: number | null;
  access: readonly Access[];
  longestPassMs: number;
};

export const PLANS: readonly Plan[] = [
  {
    id: "free", clerkSlug: "free_org", name: "Free", price: "$0", per: "per team",
    storageGB: 10, activePasses: 3, access: ["look"], longestPassMs: DAY,
  },
  {
    id: "team", clerkSlug: "team", name: "Team", price: "$12", per: "per month",
    storageGB: 1000, activePasses: 25, access: ["look", "look_add"], longestPassMs: 7 * DAY,
  },
  {
    id: "business", clerkSlug: "business", name: "Business", price: "$40", per: "per month",
    storageGB: 5000, activePasses: null, access: ["look", "look_add"], longestPassMs: 30 * DAY,
  },
];

export const planById = (id: PlanId): Plan => PLANS.find((p) => p.id === id) ?? PLANS[0];

/**
 * The active team's plan, from Clerk's `has()` (the session's plan claim, signed by Clerk).
 * A team without a paid plan is on Free.
 */
export function planFor(has: (check: { plan: string }) => boolean): Plan {
  return [...PLANS].reverse().find((p) => p.id !== "free" && has({ plan: `org:${p.clerkSlug}` })) ?? PLANS[0];
}

const durationLabel = (ms: number) => DURATIONS.find((d) => d.ms === ms)?.label ?? `${ms / DAY} days`;

/** The lines on a plan card. */
export function planLines(p: Plan): string[] {
  return [
    `${formatQuota(p.storageGB)} of storage`,
    p.activePasses === null ? "Unlimited passes" : `${p.activePasses} active passes`,
    p.access.length === 1 ? `${ACCESS[p.access[0]].label} passes only` : p.access.map((a) => ACCESS[a].label).join(" and ") + " passes",
    `Passes up to ${durationLabel(p.longestPassMs)}`,
  ];
}

/** The cheapest plan that allows it, for "needs the Team plan". */
const lowest = (ok: (p: Plan) => boolean) => PLANS.find(ok);

/** Why this plan can't issue this pass, or null if it can. */
export function passBlocked(plan: Plan, pass: { access: Access; durationMs: number; activeNow: number }): string | null {
  if (plan.activePasses !== null && pass.activeNow >= plan.activePasses) {
    const up = lowest((p) => p.activePasses === null || p.activePasses > pass.activeNow);
    return `The ${plan.name} plan allows ${plan.activePasses} active passes. Void one${up ? `, or move to the ${up.name} plan` : ""}.`;
  }
  if (!plan.access.includes(pass.access)) {
    const up = lowest((p) => p.access.includes(pass.access));
    return `${ACCESS[pass.access].label} passes need ${up ? `the ${up.name} plan` : "a higher plan"}.`;
  }
  if (pass.durationMs > plan.longestPassMs) {
    const up = lowest((p) => p.longestPassMs >= pass.durationMs);
    return `Passes longer than ${durationLabel(plan.longestPassMs)} need ${up ? `the ${up.name} plan` : "a higher plan"}.`;
  }
  return null;
}

/** Why this plan can't store `addBytes` more, or null if it can. */
export function storageBlocked(plan: Plan, usedBytes: number, addBytes: number): string | null {
  if (usedBytes + addBytes <= plan.storageGB * 1e9) return null;
  const up = lowest((p) => usedBytes + addBytes <= p.storageGB * 1e9);
  return `That file would take the team past ${formatQuota(plan.storageGB)}.${up ? ` The ${up.name} plan has ${formatQuota(up.storageGB)}.` : ""}`;
}
