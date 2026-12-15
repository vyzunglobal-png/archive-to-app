import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { GatewayError, PaymentRequiredError, RateLimitError, streamChatCompletion } from "@lovable.dev/ai-gateway";
import { buildVyzunInstructions } from "@/lib/vyzun-ai-prompt";

const schema = (maxLen: number, maxHistory: number) => z.object({
  prompt: z.string().trim().min(1).max(maxLen),
  context: z.enum(["guide", "hooks", "scripts", "bio", "safety"]),
  history: z.array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(maxLen) })).max(maxHistory).optional(),
});

/** Members get longer prompts/memory; anyone else is treated as a guest. The token is verified, never trusted. */
async function isMember(request: Request) {
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  const url = process.env["SUPABASE_URL"]; const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!token || !url || !key) return false;
  const res = await fetch(`${url.replace(/\/+$/, "")}/auth/v1/user`, { headers: { apikey: key, Authorization: `Bearer ${token}` } });
  return res.ok;
}

const fail = (status: number, text: string) => new Response(text, { status, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });

/** Streams VYZUN AI replies as plain text so the first words appear right away. */
export const Route = createFileRoute("/api/public/vyzun-ai")({
  server: {
    handlers: {
      POST: async ({ request }) => {
                const [body, member] = await Promise.all([request.json().catch(() => null), isMember(request)]);
        if (!member) return fail(401, "Sign in to use VYZUN AI.");
        const parsed = schema(2000, 8).safeParse(body);
        if (!parsed.success) return fail(400, "That message couldn't be read. Try a shorter one.");
        const data = parsed.data;
        let stream;
        try {
          stream = await streamChatCompletion({
            model: "google/gemini-3.1-flash-lite",
            messages: [{ role: "system", content: buildVyzunInstructions(data.context) }, { role: "user", content: data.prompt }],
          }, { signal: request.signal });
        } catch (error) {
          if (error instanceof RateLimitError) return fail(429, "VYZUN AI is busy right now. Try again in a moment.");
          if (error instanceof PaymentRequiredError) return fail(402, "AI credits are unavailable. The app owner needs to add credits.");
          if (error instanceof GatewayError) return fail(502, "VYZUN AI is unavailable right now.");
          throw error;
        }
        const encoder = new TextEncoder();
        const out = new ReadableStream<Uint8Array>({
          async start(controller) {
            try {
              for await (const event of stream) {
                const delta = event.choices?.[0]?.delta?.content;
                if (typeof delta === "string" && delta) controller.enqueue(encoder.encode(delta));
              }
            } catch { controller.enqueue(encoder.encode("\n\n[VYZUN AI stopped early — try again]")); }
            controller.close();
          },
        });
        return new Response(out, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no" } });
      },
    },
  },
});
