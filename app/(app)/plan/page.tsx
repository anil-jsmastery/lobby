import type { Metadata } from "next";
import { TeamScreen } from "@/components/team-screen";
import { Plans } from "@/components/plans";
import { planPrices } from "@/lib/plan-prices";

export const metadata: Metadata = { title: "Plan" };

export default async function Page() {
  const prices = await planPrices();
  return (
    <TeamScreen>
      <Plans prices={prices} />
    </TeamScreen>
  );
}
