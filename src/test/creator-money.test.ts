import { describe, expect, it } from "vitest";
import { creatorUsdSummarySchema, formatCreatorUsd, usdPayouts } from "@/lib/creator-money";

describe("creator USD accounting", () => {
  it("displays zero earnings as $0.00 and retains cents", () => {
    expect(formatCreatorUsd(0)).toBe("$0.00");
    expect(formatCreatorUsd(19.99)).toBe("$19.99");
  });
  it("never relabels historical INR payouts as USD", () => {
    expect(usdPayouts([{ currency: "INR", amount: 99 }, { currency: "USD", amount: 1.25 }])).toEqual([{ currency: "USD", amount: 1.25 }]);
  });
  it("rejects a non-dollar accounting summary", () => {
    const summary = { currency: "USD", totals: { total: 0, thisMonth: 0, pending: 0, available: 0, paid: 0 }, bySource: {}, nonUsdCount: 0 };
    expect(creatorUsdSummarySchema.parse(summary).totals.total).toBe(0);
    expect(() => creatorUsdSummarySchema.parse({ ...summary, currency: "INR" })).toThrow();
  });
});
