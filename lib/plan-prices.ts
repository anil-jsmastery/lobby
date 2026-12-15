import "server-only";
import { cacheLife } from "next/cache";
import { createClerkClient } from "@clerk/nextjs/server";
import { PLANS, type PlanId } from "@/lib/plans";

/** A plan's monthly price as Clerk charges it, e.g. "$12". Missing if Clerk couldn't be read. */
export type PlanPrices = Partial<Record<PlanId, string>>;

type Fee = { amount: number; amountFormatted: string; currencySymbol: string } | null;

/** "$12" for whole amounts, "$12.50" otherwise. */
const show = (fee: NonNullable<Fee>, symbol: string) =>
  symbol + (fee.amount % 100 === 0 ? String(fee.amount / 100) : fee.amountFormatted);

/**
 * The organization plans' prices, read from Clerk Billing and cached for a few minutes,
 * so the cards show what Clerk's checkout charges.
 */
export async function planPrices(): Promise<PlanPrices> {
  "use cache";
  cacheLife("minutes");
  try {
    // Not clerkClient(): that reads the request, which a cached function can't.
    const clerk = createClerkClient({ secretKey: process.env.CLERK_SECRET_KEY });
    const { data } = await clerk.billing.getPlanList({ payerType: "org" });
    // Clerk's free plan may have no currency; it shows in the paid plans' currency.
    const symbol = data.find((c) => c.fee?.currencySymbol)?.fee?.currencySymbol ?? "$";
    const prices: PlanPrices = {};
    for (const p of PLANS) {
      const fee = data.find((c) => c.slug === p.clerkSlug)?.fee ?? null;
      if (fee) prices[p.id] = show(fee, fee.currencySymbol || symbol);
      else if (data.some((c) => c.slug === p.clerkSlug)) prices[p.id] = `${symbol}0`;
    }
    return prices;
  } catch {
    // The cards still show the plans; the price is left off until Clerk answers.
    return {};
  }
}
