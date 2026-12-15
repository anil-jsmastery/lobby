"use client";

import type { ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { useAuth, useOrganization } from "@clerk/nextjs";
import { CheckoutButton, SubscriptionDetailsButton, usePlans } from "@clerk/nextjs/experimental";
import { planLines, PLANS, type Plan } from "@/lib/plans";
import type { PlanPrices } from "@/lib/plan-prices";
import { toast, useLobby } from "@/lib/store";

/** Clerk's permission for changing a team's plan. Admins have it by default. */
const MANAGE_BILLING = { permission: "org:sys_billing:manage" } as const;

/** One plan card. `action` is its button or link. */
export function PlanCard({ plan, price, current = false, action }: { plan: Plan; price?: string; current?: boolean; action: ReactNode }) {
  return (
    <div className={`plan${current ? " current" : ""}`}>
      <div className="plate">
        <h3>{plan.name}</h3>
        {price && <div className="price">{price}<small>{plan.per}</small></div>}
      </div>
      <ul>{planLines(plan).map((l) => <li key={l}><Check className="ic" aria-hidden />{l}</li>)}</ul>
      {action}
    </div>
  );
}

/** `prices` come from Clerk, read on the server. */
export function Plans({ prices }: { prices: PlanPrices }) {
  const s = useLobby();
  const router = useRouter();
  const { has, getToken } = useAuth();
  const team = useOrganization().organization?.name ?? "your team";
  const canChange = has?.(MANAGE_BILLING) ?? false;
  // Clerk's plan IDs, matched to ours by slug.
  const { data: clerkPlans } = usePlans({ for: "organization", pageSize: 20 });
  const clerkId = (p: Plan) => clerkPlans?.find((c) => c.slug === p.clerkSlug)?.id;

  /** The plan is read from the session token, so get a fresh one before the server reads it again. */
  async function changed(message: string) {
    await getToken({ skipCache: true }).catch(() => null);
    router.refresh();
    toast(message);
  }

  function action(p: Plan) {
    if (p.id === s?.plan) return <button className="btn" disabled>Current plan</button>;
    const label = `Switch to ${p.name}`;
    if (!s || !canChange) return <button className="btn primary" disabled>{label}</button>;
    // Free is where a team lands when its paid plan is canceled.
    if (p.id === "free") {
      return (
        <SubscriptionDetailsButton for="organization" onSubscriptionCancel={() => changed("Plan canceled. The team moves to Free when this period ends.")}>
          <button className="btn primary">{label}</button>
        </SubscriptionDetailsButton>
      );
    }
    const planId = clerkId(p);
    if (!planId) return <button className="btn primary" disabled>{label}</button>;
    return (
      <CheckoutButton planId={planId} planPeriod="month" for="organization" onSubscriptionComplete={() => changed(`Switched to the ${p.name} plan.`)}>
        <button className="btn primary">{label}</button>
      </CheckoutButton>
    );
  }

  return (
    <>
      <div className="head">
        <div>
          <h1>Plan</h1>
          <p>Storage and passes for {team}. Billed to the team, changed by owners.</p>
        </div>
      </div>
      <div className="plans">
        {PLANS.map((p) => <PlanCard key={p.id} plan={p} price={prices[p.id]} current={p.id === s?.plan} action={action(p)} />)}
      </div>
      <p className="note">
        Billing runs on Clerk. Owners can change or cancel the plan at any time.
        {s && !canChange && " Ask a team admin to change it."}
      </p>
    </>
  );
}
