import { afterEach, describe, expect, it, vi } from "vitest";
import { readableVideoDuration } from "@/lib/video-compatibility";

afterEach(() => vi.restoreAllMocks());
describe("raw video compatibility", () => {
  it("rejects undecodable uploads and releases the temporary URL", async () => {
    const video = document.createElement("video");
    vi.spyOn(document, "createElement").mockReturnValue(video);
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:compatibility-test");
    const revoke = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
    vi.spyOn(video, "load").mockImplementation(() => undefined);
    vi.spyOn(video, "pause").mockImplementation(() => undefined);
    const result = readableVideoDuration(new Blob(["unsupported"], { type: "video/mp4" }));
    video.dispatchEvent(new Event("error"));
    await expect(result).rejects.toThrow("cannot play");
    expect(revoke).toHaveBeenCalledWith("blob:compatibility-test");
    expect(video.hasAttribute("src")).toBe(false);
  });
  it("accepts a decodable raw clip without converting its bytes", async () => {
    const video = document.createElement("video");
    Object.defineProperty(video, "duration", { value: 2 });
    vi.spyOn(document, "createElement").mockReturnValue(video);
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:compatible-test");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
    vi.spyOn(video, "load").mockImplementation(() => undefined);
    vi.spyOn(video, "pause").mockImplementation(() => undefined);
    const file = new Blob(["raw"], { type: "video/mp4" });
    const result = readableVideoDuration(file);
    video.dispatchEvent(new Event("loadeddata"));
    await expect(result).resolves.toBe(2);
    expect(URL.createObjectURL).toHaveBeenCalledWith(file);
  });
});