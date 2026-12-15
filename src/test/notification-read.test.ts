import { describe, expect, it } from "vitest";
import { applyReadThrough } from "@/lib/notification-read";
describe("Activity badge cutoff", () => {
  it("keeps the badge at zero for new notifications while Activity is open", () => {
    const rows = [{ created_at: "2026-12-02T12:30:00Z", is_read: false }];
    expect(applyReadThrough(rows, "2026-12-02T12:20:00Z", true).filter(row => !row.is_read)).toHaveLength(0);
    expect(applyReadThrough(rows, "2026-12-02T12:20:00Z", false).filter(row => !row.is_read)).toHaveLength(1);
  });
  it("clears three old unread notifications to zero", () => {
    const rows = [1, 2, 3].map(n => ({ id: n, created_at: "2026-11-29T14:19:00+00:00", is_read: false }));
    expect(applyReadThrough(rows, "2026-11-29T14:20:00.000Z").filter(n => !n.is_read)).toHaveLength(0);
  });
  it("preserves a genuinely new unread notification and masks stale refetches", () => {
    const rows = [{ created_at: "2026-11-29T14:19:59.999Z", is_read: false }, { created_at: "2026-11-29T14:20:00.001Z", is_read: false }];
    expect(applyReadThrough(rows, "2026-11-29T14:20:00.000Z").map(n => n.is_read)).toEqual([true, false]);
  });
});