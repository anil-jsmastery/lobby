"use client";

import type { ReactNode } from "react";
import { Check } from "lucide-react";
import { useOrganization } from "@clerk/nextjs";
import { PLANS } from "@/lib/fake/data";
import { switchPlan, useUi } from "@/lib/store";

type Plan = (typeof PLANS)[number];

/** One plan card. `action` is its button or link. */
export function PlanCard({ plan, current = false, action }: { plan: Plan; current?: boolean; action: ReactNode }) {
  return (
    <div className={`plan${current ? " current" : ""}`}>
      <div className="plate">
        <h3>{plan.name}</h3>
        <div className="price">{plan.price}<small>{plan.per}</small></div>
      </div>
      <ul>{plan.lines.map((l) => <li key={l}><Check className="ic" aria-hidden />{l}</li>)}</ul>
      {action}
    </div>
  );
}

export function Plans() {
  const current = useUi()?.plan;
  const team = useOrganization().organization?.name ?? "your team";
  return (
    <>
      <div className="head">
        <div>
          <h1>Plan</h1>
          <p>Storage and passes for {team}. Billed to the team, changed by owners.</p>
        </div>
      </div>
      <div className="plans">
        {PLANS.map((p) => (
          <PlanCard
            key={p.id}
            plan={p}
            current={p.id === current}
            action={p.id === current
              ? <button className="btn" disabled>Current plan</button>
              : <button className="btn primary" disabled={!current} onClick={() => switchPlan(p.id)}>Switch to {p.name}</button>}
          />
        ))}
      </div>
      <p className="note">Billing runs on Clerk. Owners can change or cancel the plan at any time.</p>
    </>
  );
}
