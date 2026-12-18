<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules
- Schema lives in drizzle/migrations, applied through Lovable's migration tool; why: the source Vyzun project used this layout and Cloud records migrations there.
- Storage buckets `avatars` and `reel-media` are private and read via signed URLs; why: workspace policy blocks public buckets.
- New raw Reel files use private `reels` and image files use private `posts`; persist bucket/path pairs and refresh signed read links, because expiring URLs are not durable media identifiers.
- Reels and Vibe Feed use ten-row descending `(created_at,id)` keyset pages and prefetch at item seven; offset scans become slower and unstable during concurrent inserts.
- Mount feed videos only for the active item and its two neighbors; release source/decoder on unmount to bound mobile media memory.
- Do not persist private messages or infinite feed pages to browser-wide caches; sessions and media permissions must not leak across accounts.
- Anonymous secrets expose column-limited reads, and private chat creation/membership writes use only the authorized direct-chat RPC; row ownership alone must not reveal sender identities or admit strangers.
- Raw video imports must decode a frame before upload and must not transcode; report unsupported formats instead of leaving a black player.
- Files over 6 MiB use signed-token TUS uploads in 6 MiB chunks; smaller files use direct signed PUT, avoiding whole-file memory copies and app-server transfer.
- `vibe_feed.author_id` is not readable by clients; read `public_author_id` (null when anonymous) and look up real authors only in security-definer SQL or server code; anonymous media goes under `anon/` paths. Why: anonymity must hold against inspecting network traffic.
- Hint unlocks are written only by server-side SQL (`claim_rewarded_ad`, future payment webhooks) into `unlocked_hints`; `reveal_hints` returns only unlocked tier fields. Why: unlocks must not be forgeable on the device.
- In-app content shared to DMs uses `chat_messages.attachment` JSON parsed with `parseAttachment`, never raw URLs in `body`. Why: safe, playable cards and expiring media links are re-signed on render.
- Per-person chat state (mute/pin/archive/delete) lives in `chat_preferences`; delete sets `cleared_at` instead of leaving the chat. Why: others keep the chat and new messages can still arrive.
- Text messages and Reel attachments use MessageActionTrigger for tap/500ms-hold/context-menu actions; Reel playback has a separate link. Why: attachment actions stay consistent without hijacking Play.
- Page headers, bottom navigation and full-screen backdrops reuse the body's viewport-fixed --app-background through app-chrome or equivalent; searches and surfaces use neon-search/glass-surface tokens. Why: a single page plane prevents page-specific color strips while preserving clear video playback.

- Creator summaries use the authenticated USD aggregate RPC and account-scoped short-lived query cache; never sum mixed currencies or fetch the entire earnings ledger, to preserve accounting accuracy and bounded transfers.
- Settings and their child sheets use opaque vz-modal-backdrop/vz-modal-surface styles; preserve theme text tokens while preventing underlying page bleed-through.
- The Vibe Map is plain Leaflet loaded in an effect (`VibeMap.tsx`) with markers drawn imperatively; React state must not track map move/zoom. Why: SSR safety and no re-renders while dragging.
- Map pins are saved only through the `save_campus_pin` RPC; hint text lives in owner-only `campus_pin_hints` and `campus_pins.glow` is server-set. Why: pin and hint stay atomic, and paid hints/glow can't be read or forged on the device.
- "Near Me" location is rounded and kept in component state only, never stored or sent. Why: live GPS must not reach other users.
- Map place search goes through `searchPlaces` (Nominatim unfiltered, then Photon, then a romanized-Hindi spelling); results are ranked by matched words, never dropped by place type. Why: tiny villages and local schools must stay findable.
- Map base layers are OpenStreetMap standard (street, undimmed in both themes), Esri World Imagery (satellite) and imagery plus Esri reference labels (hybrid), native zoom capped below the map's max; do not load CARTO basemaps. Why: CARTO needs a key, labels must stay readable in Dark Neon, and rural imagery returns placeholder tiles past its native zoom.
- Café pins are saved only through the `save_sponsored_spot` RPC, which never sets `status`; `sponsored_spots.status = 'active'` and `active_until` are written only by server-side payment code or admins. Why: a paid slot must not be forgeable on the device.
- Classes that change at runtime go on the wrapper around the Leaflet container, never on the container itself. Why: React rewriting `className` wipes Leaflet's own classes.
