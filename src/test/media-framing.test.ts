import { expect, it } from "vitest";
import { framedRect } from "@/lib/media/framing";
import { AVATAR_MAX_BYTES } from "@/lib/avatar";
it("compresses DP below 250KB", () => expect(AVATAR_MAX_BYTES).toBe(250 * 1024));
it("fit keeps all of a landscape photo inside a vertical Reel", () => {
  expect(framedRect(1000, 500, 720, 1280, { zoom: 1, x: 0, y: 0, fit: "fit" })).toEqual({ x: 0, y: 460, width: 720, height: 360 });
});
it("fill framing preserves zoom and reposition when exporting", () => {
  expect(framedRect(1000, 1000, 720, 720, { zoom: 2, x: 0.1, y: -0.1, fit: "fill" })).toEqual({ x: -288, y: -432, width: 1440, height: 1440 });
});
