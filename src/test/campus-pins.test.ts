import { describe, expect, it } from "vitest";
import { SEARCH_DEBOUNCE_MS, isSpotLive, WORLD_VIEW, PLACE_FRAMES, framePlace, placeType, boundsAround, HINT_TIERS, romanizeHindi, filterPins, formatHintPrice, liveCampusPins, normalizePinLocation, parseMapSearch, type CampusPin } from "@/lib/campus-pins";

const pin = (id: string, user_id: string, lat = 34.0689, lng = -118.4452): CampusPin => ({ id, user_id, emoji: "pin", note: "", lat, lng, expires_at: "2026-12-02T12:00:01Z" });

describe("vibe map pins", () => {
  it("removes expired pins immediately instead of waiting for a refresh", () => {
    const now = Date.parse("2026-12-02T12:00:00Z");
    expect(liveCampusPins([{ ...pin("old", "u"), expires_at: "2026-12-02T12:00:00Z" }, pin("live", "u")], now).map(p => p.id)).toEqual(["live"]);
  });
  it("opens on the whole world, with no campus built in", () => {
    expect(WORLD_VIEW).toEqual({ lat: 20, lng: 0, zoom: 2 });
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
    expect(parseMapSearch("Ub")).toEqual({ kind: "place", query: "Ub" });
    expect(parseMapSearch("a")).toBeNull();
    expect(parseMapSearch("@")).toBeNull();
  });
  it("keeps pin locations inside the world", () => {
    expect(normalizePinLocation(95, 190)).toEqual({ lat: 85, lng: -170 });
    expect(normalizePinLocation(34.068912345, -118.445212345)).toEqual({ lat: 34.06891, lng: -118.44521 });
  });
  it("gives every village, town, school and campus the same type wherever it is", () => {
    expect([placeType("place", "village"), placeType("place", "hamlet"), placeType("boundary", "subdistrict"), placeType("place", "city")]).toEqual(["village", "hamlet", "subdistrict", "city"]);
    expect([placeType("amenity", "school"), placeType("amenity", "college"), placeType("building", "university")]).toEqual(["school", "college", "university"]);
    expect([placeType("highway", "residential"), placeType("railway", "station")]).toEqual(["street", "landmark"]);
  });
  it("frames villages and towns at zoom 14-16 and schools, colleges and campuses at 15-17", () => {
    for (const type of ["village", "town", "hamlet"] as const) expect([PLACE_FRAMES[type].min, PLACE_FRAMES[type].max]).toEqual([14, 16]);
    for (const type of ["school", "college", "university"] as const) expect([PLACE_FRAMES[type].min, PLACE_FRAMES[type].max]).toEqual([15, 17]);
    const village = { type: "village" as const, lat: 28.8065, lng: 78.9365, bounds: boundsAround({ lat: 28.8065, lng: 78.9365 }, 2), area: false };
    expect(framePlace(village, 9)).toEqual({ lat: 28.8065, lng: 78.9365, zoom: 15 });
  });
  it("fits a campus outline but never closer or wider than its range, staying on the place's own point when it is too big", () => {
    const campus = { type: "university" as const, lat: 34.0709, lng: -118.4469, bounds: [[34.05, -118.46], [34.08, -118.43]] as [[number, number], [number, number]], area: true };
    expect(framePlace(campus, 15.4).zoom).toBe(15);
    expect(framePlace(campus, 19).zoom).toBe(17);
    expect(framePlace(campus, 12)).toEqual({ lat: 34.0709, lng: -118.4469, zoom: 15 });
    expect(framePlace(campus, 15.4).lat).toBeCloseTo(34.065, 3);
  });
  it("spells Hindi place names in Latin letters so they can be found", () => {
    expect(romanizeHindi("मुंडा पांडे")).toBe("munda pande");
    expect(romanizeHindi("रामपुर")).toBe("rampur");
    expect(romanizeHindi("मुरादाबाद")).toBe("muradabad");
    expect(romanizeHindi("Mundha Pande")).toBeNull();
  });
  it("waits 350ms after typing before searching", () => {
    expect(SEARCH_DEBOUNCE_MS).toBe(350);
  });
  it("shows a café pin to everyone only once it is active and inside its paid period", () => {
    const now = Date.parse("2026-12-17T00:00:00Z");
    expect(isSpotLive({ status: "preview", active_until: null }, now)).toBe(false);
    expect(isSpotLive({ status: "preview", active_until: "2027-01-17T00:00:00Z" }, now)).toBe(false);
    expect(isSpotLive({ status: "active", active_until: "2027-01-17T00:00:00Z" }, now)).toBe(true);
    expect(isSpotLive({ status: "active", active_until: "2026-12-16T00:00:00Z" }, now)).toBe(false);
  });
});
