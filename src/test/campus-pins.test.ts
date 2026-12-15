import { describe, expect, it } from "vitest";
import { DEFAULT_CENTER, HINT_TIERS, filterPins, formatHintPrice, liveCampusPins, normalizePinLocation, parseMapSearch, type CampusPin } from "@/lib/campus-pins";

const pin = (id: string, user_id: string, lat = DEFAULT_CENTER.lat, lng = DEFAULT_CENTER.lng): CampusPin => ({ id, user_id, emoji: "pin", note: "", lat, lng, expires_at: "2026-12-02T12:00:01Z" });

describe("vibe map pins", () => {
  it("removes expired pins immediately instead of waiting for a refresh", () => {
    const now = Date.parse("2026-12-02T12:00:00Z");
    expect(liveCampusPins([{ ...pin("old", "u"), expires_at: "2026-12-02T12:00:00Z" }, pin("live", "u")], now).map(p => p.id)).toEqual(["live"]);
  });
  it("opens on UCLA", () => {
    expect(DEFAULT_CENTER).toEqual({ lat: 34.0689, lng: -118.4452 });
  });
  it("offers hint unlock tiers of $0.10, $0.25, $0.50 and $0.99", () => {
    expect(HINT_TIERS.map(formatHintPrice)).toEqual(["$0.10", "$0.25", "$0.50", "$0.99"]);
  });
  it("Friends shows only pins by people I vibe with", () => {
    const pins = [pin("a", "friend"), pin("b", "stranger")];
    expect(filterPins(pins, "friends", { friendIds: new Set(["friend"]) }).map(p => p.id)).toEqual(["a"]);
    expect(filterPins(pins, "friends")).toEqual([]);
    expect(filterPins(pins, "all").length).toBe(2);
  });
  it("Near Me keeps pins around my area and drops far ones", () => {
    const pins = [pin("ucla", "u1"), pin("delhi", "u2", 28.61, 77.21)];
    expect(filterPins(pins, "near", { near: { lat: 34.05, lng: -118.25 } }).map(p => p.id)).toEqual(["ucla"]);
  });
  it("treats @name as a friend search and other text as a place search", () => {
    expect(parseMapSearch("@Maya_01")).toEqual({ kind: "user", username: "maya_01" });
    expect(parseMapSearch("  MJPRU ")).toEqual({ kind: "place", query: "MJPRU" });
    expect(parseMapSearch("ab")).toBeNull();
    expect(parseMapSearch("@")).toBeNull();
  });
  it("keeps pin locations inside the world", () => {
    expect(normalizePinLocation(95, 190)).toEqual({ lat: 85, lng: -170 });
    expect(normalizePinLocation(34.068912345, -118.445212345)).toEqual({ lat: 34.06891, lng: -118.44521 });
  });
});
