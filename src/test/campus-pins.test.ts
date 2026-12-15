import { describe, expect, it } from "vitest";
import { clampPinPosition, liveCampusPins } from "@/lib/campus-pins";

describe("campus pin placement", () => {
  it("removes expired pins immediately instead of waiting for a refresh", () => {
    const now = Date.parse("2026-12-02T12:00:00Z");
    const common = { user_id: "u", emoji: "pin", note: "", x: 50, y: 50 };
    expect(liveCampusPins([{ ...common, id: "old", expires_at: "2026-12-02T12:00:00Z" }, { ...common, id: "live", expires_at: "2026-12-02T12:00:01Z" }], now).map(pin => pin.id)).toEqual(["live"]);
  });
  it("keeps pins inside the map edges (4%–96%)", () => {
    expect(clampPinPosition(-10)).toBe(4);
    expect(clampPinPosition(120)).toBe(96);
    expect(clampPinPosition(50.456)).toBe(50.46);
  });
});
