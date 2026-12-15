import { z } from "zod";

const amount = z.coerce.number().finite();
export const creatorUsdSummarySchema = z.object({
  currency: z.literal("USD"),
  totals: z.object({ total: amount, thisMonth: amount, pending: amount, available: amount, paid: amount }),
  bySource: z.record(z.string(), amount),
  nonUsdCount: z.coerce.number().int().nonnegative(),
});

const usdFormatter = new Intl.NumberFormat("en-US", {
  style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2,
});
export function formatCreatorUsd(value: number) {
  return usdFormatter.format(value);
}

/** Historic non-USD payouts must never be relabelled as dollars. */
export function usdPayouts<T extends { currency: string }>(payouts: T[]) {
  return payouts.filter((payout) => payout.currency === "USD");
}
