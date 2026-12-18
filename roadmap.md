# VYZUN production repair
- [x] Obsidian-violet ambient background, luminous glass cards and unified brand controls in Dark Neon and Light Glass; checked onboarding, seven main screens, open chat and desktop layouts in both themes without changing functionality or text.
- [x] Unified dark-cyber background, matching headers/navigation, neon capsule searches and shared glass message/card/input surfaces; checked seven screens on mobile/desktop with no horizontal overflow or runtime errors, and nine regression tests passed.
- [x] Ten-item cursor pages and item-seven prefetch for Reels and Vibe Feed; verified twelve photo posts across two pages.
- [x] Raw direct uploads, post photo/video rendering, enforced upload limits; verified consecutive Reel publishing and desktop/mobile video posts.
- [x] Three-slot playback, bounded feed work, no scrolling backdrop blur; verified playable H.264 Reels and explicit incompatible-video errors.
- [x] Verify share/download, live song results, avatar crop/save, two-account secrets/chat, campus controls and Activity clearing; repair concrete failures.
- [x] Harden private chat admission, anonymous sender columns, verified badges, generated scores and private engagement totals; all 94 regression tests passed.
- [x] Reject unsupported raw video uploads with a clear compatibility error; do not add cloud conversion.
- [ ] Million-concurrent-user capacity and 60fps guarantees: blocked on representative load tests and infrastructure capacity planning.
- [x] Signed-token resumable uploads for files over 6 MiB; verified a seven-megabyte photo uploads through POST/PATCH chunks and renders in the feed.
- [ ] Full scanner-result verification: interface checked, but a real portrait scan was not exercised.
- [ ] Bank-grade certification and immediate withdrawal of previously issued media links: not established; short-lived signed links reduce exposure but do not revoke existing links immediately.
- [ ] Consent-based Aura Battle matchmaking: not implemented; existing Battle control explains consent requirements instead of creating a match.
# Secrets, chat & monetization upgrade (Dec 2026)
- [x] Anonymous authors hidden server-side; anonymous media uploaded under anon/ paths.
- [x] Hint tiers 1–3 with permanent per-viewer unlocks; free 15-second reward video unlock.
- [ ] Paid hint unlocks ($0.99/$2.99/$9.99): waiting — owner chose not to connect payments yet.
- [ ] Real ad-network rewarded video: no ad network connected; reward player shows sponsored vibes or a VYZUN promo.
- [x] Profile Posts grid with full view, vibes and comments.
- [x] Reel and Aura Challenge cards in 1:1 chat.
- [ ] Give sent Reels the text-message action menu, with working copy/share/reply/unsend and separate Play; verify in a signed-in chat.
- [x] Long-press chat actions: delete, mute, pin, archive.
- [x] Search history saves only full searches/tapped results; Trending shows real first frames + play counts.
- [x] Daily aura title/palette shift, countdown, account-saved 🔥 streak, Campus Mood answer, send challenge to DM.
- [x] Sponsored vibes in feed (every 6th post) from admin-managed sponsored_vibes rows.

# Current Settings and Creator repair
- [x] USD-only Creator Dashboard with two-decimal amounts and safe treatment of historical currencies.
- [x] Opaque Settings and child sheets without underlying page bleed-through.
- [x] Reduce repeated Creator loading and Settings off-screen rendering; verify in both themes.

# Vibe Map: clear labels, live suggestions, café pins (Dec 2026)
- [x] Daylight street map in both themes; Street / Satellite / Hybrid switch.
- [x] Live suggestions 350ms after typing, for places and @usernames; results fly in at zoom 16-18.
- [x] Café / spot claim form, gold preview pin for its owner, info card with Claim Offer / Directions.
- [ ] Café pins visible to everyone: waiting on payments being connected ($99/mo); until then only the owner sees their preview.
