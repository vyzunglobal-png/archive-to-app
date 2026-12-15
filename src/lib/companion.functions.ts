import { createServerFn } from "@tanstack/react-start";
import { getRequest, setResponseHeader } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { extractNavMarker, type NavTarget } from "@/lib/vyzun-nav";
import { buildVyzunInstructions } from "@/lib/vyzun-ai-prompt";

type AskInput = { prompt: string; context: "guide" | "hooks" | "scripts" | "bio" | "safety"; history?: { role: "user" | "assistant"; content: string }[] | undefined };
type AskResult = { ok: boolean; text: string; navigate: NavTarget | null };

const askSchema = (maxLen: number, maxHistory: number) => z.object({
  prompt: z.string().trim().min(1).max(maxLen),
  context: z.enum(["guide", "hooks", "scripts", "bio", "safety"]),
  // The visible VYZUN AI conversation only — the client passes it explicitly; private chats are never included.
  history: z.array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(maxLen) })).max(maxHistory).optional(),
});

async function runVyzunAI(data: AskInput): Promise<AskResult> {
  setResponseHeader("Cache-Control", "no-store");
  const key = process.env["LOVABLE_API_KEY"];
  if (!key) return { ok: false, text: "VYZUN AI is not connected yet.", navigate: null };
  const { createResponsesCall } = await import("@/lib/ai/responses.server");
  const instructions = buildVyzunInstructions(data.context);
  try {
    const call = createResponsesCall(getRequest(), {
      baseURL: "https://ai.gateway.lovable.dev/v1", apiKey: key, model: "openai/gpt-6-astra",
    }, [...(data.history ?? []), { role: "user", content: data.prompt }], instructions);
    const raw = await call.result.text;
    if (!raw.trim()) return { ok: false, text: "VYZUN AI could not answer this request.", navigate: null };
    const { text, target } = extractNavMarker(raw);
    return { ok: true, text: text || "On it ✨", navigate: target };
  } catch (error) {
    const status = error && typeof error === "object" && "statusCode" in error ? Number(error.statusCode) : 0;
    return { ok: false, navigate: null, text: status === 429 ? "VYZUN AI is busy right now. Try again in a moment." : status === 402 ? "AI credits are unavailable. The app owner needs to add credits." : status === 403 ? "AI access is disabled for this app. The app owner needs to restore access." : "VYZUN AI is unavailable right now. Your message was not sent again." };
  }
}

/** Signed-in members: full prompts and longer conversation memory. */
export const askVyzunAI = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => askSchema(2000, 8).parse(input))
  .handler(({ data }) => runVyzunAI(data));

/** Guests: shorter prompts and memory so the open guide stays light. No account data is involved. */
export const askVyzunGuestAI = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => askSchema(600, 4).parse(input))
  .handler(({ data }) => runVyzunAI(data));
