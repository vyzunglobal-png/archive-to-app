import { describe, expect, it } from "vitest";
import { clampOffset, MAX_ZOOM, MIN_ZOOM } from "@/components/vyzun/AvatarCropper";

describe("DP cropper", () => {
  it("zooms from 1x to 3x", () => { expect(MIN_ZOOM).toBe(1); expect(MAX_ZOOM).toBe(3); });
  it("at 1x a square photo cannot move (it exactly fills the circle)", () => {
    expect(clampOffset(50, -50, 1, 1000, 1000)).toEqual({ x: 0, y: 0 });
  });
  it("at 2x the photo can move up to half the frame in each direction", () => {
    expect(clampOffset(500, -500, 2, 1000, 1000)).toEqual({ x: 140, y: -140 });
  });
});
