import { describe, expect, it } from "vitest";
import { addSearch, readSearches, SEARCH_HISTORY_MAX, type RecentSearch } from "@/lib/search-history";

describe("recent searches", () => {
  it("keeps earlier searches when a new one is added", () => {
    expect(addSearch([{ label: "alice" }], { label: "bob" }).map(e => e.label)).toEqual(["bob", "alice"]);
  });
  it("moves a repeated search to the top without duplicating it", () => {
    expect(addSearch([{ label: "bob" }, { label: "Alice" }], { label: "alice" }).map(e => e.label)).toEqual(["alice", "bob"]);
  });
  it("never saves a single keystroke", () => {
    expect(addSearch([], { label: "U" })).toEqual([]);
    expect(readSearches({ getItem: () => JSON.stringify(["U", "uma"]) })).toEqual([{ label: "uma" }]);
  });
  it("saves a tapped person with their username and photo", () => {
    const list = addSearch([], { label: "Uma", username: "uma", avatar: "https://x/a.png" });
    expect(list[0]).toEqual({ label: "Uma", username: "uma", avatar: "https://x/a.png" });
  });
  it("caps the list", () => {
    let list: RecentSearch[] = [];
    for (let i = 0; i < 30; i++) list = addSearch(list, { label: `q${i}` });
    expect(list).toHaveLength(SEARCH_HISTORY_MAX);
  });
  it("survives corrupt storage", () => {
    expect(readSearches({ getItem: () => "{bad" })).toEqual([]);
  });
});
