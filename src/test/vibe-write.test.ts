import { describe, expect, it, vi } from "vitest";
import { writeVibe } from "@/lib/vibe-write";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
function setup(error: { code: string } | null = null) {
  const insert = vi.fn().mockResolvedValue({ error });
  const eq = vi.fn();
  eq.mockReturnValueOnce({ eq }).mockResolvedValueOnce({ error });
  const remove = vi.fn(() => ({ eq }));
  const from = vi.fn(() => ({ insert, delete: remove }));
  return { client: { from } as unknown as Pick<SupabaseClient<Database>, "from">, from, insert, remove, eq };
}
describe("authenticated Vibe toggle", () => {
  it("inserts the authenticated follower and reel creator without requiring UPDATE", async () => {
    const mock = setup(); await writeVibe(mock.client, "authenticated-user", "reel-creator", true);
    expect(mock.from).toHaveBeenCalledWith("social_connections");
    expect(mock.insert).toHaveBeenCalledWith({ follower_id: "authenticated-user", following_id: "reel-creator", state: "active" });
  });
  it("deletes only that user's connection when toggled off", async () => {
    const mock = setup(); await writeVibe(mock.client, "authenticated-user", "reel-creator", false);
    expect(mock.eq.mock.calls).toEqual([["follower_id", "authenticated-user"], ["following_id", "reel-creator"]]);
  });
  it("treats a duplicate follow as successful rather than a false failure", async () => {
    const mock = setup({ code: "23505" }); await expect(writeVibe(mock.client, "me", "creator", true)).resolves.toBeUndefined();
  });
  it("does not hide genuine permission or network errors", async () => {
    const mock = setup({ code: "42501" }); await expect(writeVibe(mock.client, "me", "creator", true)).rejects.toEqual({ code: "42501" });
  });
  it("never writes self connections", async () => {
    const mock = setup(); await expect(writeVibe(mock.client, "me", "me", true)).rejects.toThrow("invalid_connection"); expect(mock.from).not.toHaveBeenCalled();
  });
});