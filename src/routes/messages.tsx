import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { MessagesView } from "@/components/vyzun/MessagesView";

export const Route = createFileRoute("/messages")({
  validateSearch: (search: Record<string, unknown>): { to?: string } =>
    typeof search['to'] === "string" && /^@?[a-z0-9._]{2,30}$/i.test(search['to']) ? { to: search['to'].replace(/^@/, "").toLowerCase() } : {},
  head: () => ({ meta: [
    { title: "Messages & VYZUN AI — VYZUN" },
    { name: "description", content: "Your private chats and VYZUN creative AI companion." },
    { property: "og:title", content: "Messages & VYZUN AI — VYZUN" },
    { property: "og:description", content: "Connect privately and create with your VYZUN AI companion." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" },
  ] }), component: MessagesPage,
});
function MessagesPage() {
  const { to } = Route.useSearch();
  return <div className="vz-messages min-h-dvh pb-28"><header className="app-chrome vz-messages-header sticky top-0 z-30 flex items-center gap-3 px-5 py-4"><Link to="/secrets" aria-label="Back to Secrets"><ArrowLeft className="h-5 w-5" /></Link><h1 className="font-display text-xl font-semibold">Messages</h1></header><main className="mx-auto max-w-lg px-5 py-4"><MessagesView key={to ?? "all"} {...(to ? { startWith: to } : {})} /></main></div>;
}