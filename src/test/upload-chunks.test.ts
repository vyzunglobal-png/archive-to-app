import { describe, expect, it } from "vitest";
import { UPLOAD_CHUNK_BYTES } from "@/lib/upload";

describe("direct Cloud upload chunks", () => {
  it("uses the storage service's required 6 MiB chunk size", () => {
    expect(UPLOAD_CHUNK_BYTES).toBe(6 * 1024 * 1024);
    expect(Math.ceil(100 * 1024 * 1024 / UPLOAD_CHUNK_BYTES)).toBe(17);
  });
});