import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { AvatarCropper } from "@/components/vyzun/AvatarCropper";
import { useAvatarUpload } from "@/hooks/use-avatar-upload";
import { toast } from "sonner";
import {
  BadgeCheck,
  Camera,
  Crown,
  MessageCircle,
  QrCode,
  Settings,
  Sparkles,
  Gem,
  Plane,
  Video,
  Wallet2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ReelStudio } from "@/components/vyzun/ReelStudio";
import { PaidActionSheet, type PaidAction } from "@/components/vyzun/PaidActionSheet";
import { useT, useVyzun } from "@/lib/vyzun-store";
import { CreatorDashboardSheet } from "@/components/vyzun/CreatorDashboardSheet";
import { PrimeSheet } from "@/components/vyzun/PrimeSheet";
import { SettingsSheet } from "@/components/vyzun/SettingsSheet";
import { VibeWithButton } from "@/components/vyzun/VibeWithButton";
import { QRCodeSVG } from "qrcode.react";
import { ActionDialog } from "@/components/vyzun/ActionDialog";
import { secretDropLink } from "@/lib/vyzun-links";
import { cn } from "@/lib/utils";
import { useVyzunSession } from "@/hooks/use-vyzun-session";
import { usePublicProfile } from "@/lib/social";
import { useCreatorReels } from "@/lib/reel-feed";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { SafetyMenu } from "@/components/vyzun/SafetyMenu";
import { useMyBlocks } from "@/lib/safety-actions";
import { BackButton } from "@/components/vyzun/BackButton";
import { VibeListSheet, type VibeKind } from "@/components/vyzun/VibeListSheet";
import { useProfilePosts, type ProfilePost } from "@/lib/profile-posts";
import { PostViewer } from "@/components/vyzun/PostViewer";

export const Route = createFileRoute("/profile")({
  validateSearch: (search: Record<string, unknown>) => ({
    u: typeof search['u'] === "string" && search['u'].trim() ? String(search['u']).trim().slice(0, 30) : undefined,
    ...(search['settings'] === "1" || search['settings'] === 1 ? { settings: "1" as const } : {}),
  }),
  head: () => ({
    meta: [
      { title: "Your VYZUN Profile — Vibers, Reels & Creator Tools" },
      {
        name: "description",
        content:
          "Manage your VYZUN identity: Vibers, Vibing, Reels, Aura Cards, Scan history, Prime and the Creator Dashboard.",
      },
      { property: "og:title", content: "Your VYZUN Profile" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      {
        property: "og:description",
        content: "Vibers, Reels, Aura Cards, Prime and real-money creator earnings on VYZUN.",
      },
    ],
  }),
  component: ProfilePage,
});

function ProfilePage() {
  const { state } = useVyzun();
  const { u, settings: openSettings } = Route.useSearch();
  const tr = useT();
  const navigate = useNavigate();
  const { session, profile: cloud } = useVyzunSession();
  const [tab, setTab] = useState<"posts" | "reels" | "aura">("posts");
  const [sheet, setSheet] = useState<null | "prime" | "creator" | "settings">(openSettings ? "settings" : null);
  useEffect(() => { if (openSettings) setSheet("settings"); }, [openSettings]);
  const [studioOpen, setStudioOpen] = useState(false);
  const [paid, setPaid] = useState<PaidAction | null>(null);
  const [qrOpen, setQrOpen] = useState(false);
  const [qrLink, setQrLink] = useState("");
  const [qrNotice, setQrNotice] = useState<string | null>(null);
  useEffect(() => { setQrLink(secretDropLink(window.location.origin, u ?? cloud?.username ?? state.profile.username)); }, [state.profile.username, cloud?.username, u]);
  const p = state.profile;
  const myHandle = cloud?.username ?? p.username;
  const isSelf = !u || u.toLowerCase() === myHandle.toLowerCase();
  const other = usePublicProfile(isSelf ? undefined : u);
  const viewed = isSelf ? cloud : (other.data ?? null);
  const viewedName = viewed?.display_name || (isSelf ? p.displayName : (u ?? p.username));
  const viewedHandle = viewed?.username ?? (isSelf ? myHandle : (u ?? p.username));
  const viewedBio = viewed?.bio ?? (isSelf ? p.bio : "");
  const viewedAvatar = viewed?.avatar_url ?? (isSelf && !session ? p.avatar ?? null : null);
  const blocks = useMyBlocks(session?.user.id);
  const isBlocked = !isSelf && !!viewed?.id && !!blocks.data?.has(viewed.id);
  const reels = useCreatorReels(viewed?.id, isSelf && !!session);
  const posts = useProfilePosts(viewed?.id);
  const [openPost, setOpenPost] = useState<ProfilePost | null>(null);
  const [vibeList, setVibeList] = useState<VibeKind | null>(null);
  const photoInput = useRef<HTMLInputElement>(null);
  const [photo, setPhoto] = useState<File | null>(null);
  const avatarUpload = useAvatarUpload();
  const cardsOwner = isSelf ? session?.user.id : viewed?.id;
  const cloudCards = useQuery({
    queryKey: ["aura-cards", cardsOwner], enabled: !!cardsOwner, staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from("aura_cards").select("id,headline,rarity,score,percentile").eq("user_id", cardsOwner ?? "").order("created_at", { ascending: false }).limit(30);
      if (error) throw error;
      return data ?? [];
    },
  });
  const auraCards = !isSelf ? (cloudCards.data ?? []) : cloudCards.data?.length ? cloudCards.data : state.auraCards;

  return (
    <div className={cn("pb-28", !isSelf && "vz-fullscreen pb-10")}>
      {photo && <AvatarCropper file={photo} onCancel={() => setPhoto(null)} onSave={file => { setPhoto(null); void avatarUpload.save(file).catch(error => toast.error(error instanceof Error ? error.message : "Couldn't save your photo.")); }} />}
      {isSelf && session && <input ref={photoInput} type="file" accept="image/*" aria-label={tr("profile.edit")} className="hidden" onChange={event => { const file = event.target.files?.[0]; if (file) setPhoto(file); event.target.value = ""; }} />}
      <header className="mx-auto max-w-lg px-5 pt-6">
        {!isSelf && <BackButton />}
        <div className="mt-2 flex items-center gap-4">
          <div className="relative shrink-0">
            <Button variant="ghost" disabled={avatarUpload.uploading} onClick={() => { if (isSelf && session) photoInput.current?.click(); }} aria-label={isSelf && session ? "Change profile photo" : `@${viewedHandle}`} className="profile-squircle grid h-20 w-20 place-items-center overflow-hidden rounded-3xl border-2 border-cyan bg-gradient-vyzun p-0 text-2xl font-bold text-primary-foreground">{viewedAvatar ? <img src={viewedAvatar} alt={`@${viewedHandle}`} className="h-full w-full object-cover" /> : viewedHandle[0]?.toUpperCase()}</Button>
            {isSelf && session && (
              <button
                type="button"
                disabled={avatarUpload.uploading}
                onClick={() => photoInput.current?.click()}
                aria-label="Upload new profile picture"
                className="bg-gradient-brand absolute -bottom-1 -right-1 grid h-7 w-7 place-items-center rounded-full border-2 border-background text-primary-foreground shadow-sm active:scale-95"
              >
                <Camera className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <div className="min-w-0">
            <h1 className="flex items-center gap-1.5 truncate text-xl font-semibold">
              {viewedName}
              {(viewed ? viewed.is_verified : isSelf && p.verified) && <BadgeCheck className="h-5 w-5 shrink-0 text-cyan" />}
            </h1>
            <p className="text-sm text-muted-foreground">@{viewedHandle}</p>
            {viewedBio && <p className="mt-1 text-sm">{viewedBio}</p>}
            {isBlocked && <p className="mt-1 text-xs text-destructive">You blocked this person. Unblock from the ⋯ menu.</p>}
          </div>
        </div>

        <div className="mt-5 grid grid-cols-3 gap-3 text-center">
          {[
            { key: "vibers" as const, label: tr("profile.vibers"), value: viewed ? viewed.vibers_count : isSelf ? p.vibers : "—" },
            { key: "vibing" as const, label: tr("profile.vibing"), value: viewed ? viewed.vibing_count : isSelf ? p.vibing : "—" },
            { key: null, label: tr("profile.auraCards"), value: isSelf || cloudCards.isSuccess ? auraCards.length : "—" },
          ].map((s) => s.key ? (
            <button key={s.label} type="button" disabled={!viewed} onClick={() => setVibeList(s.key)} aria-label={`${s.label}: ${s.value}`} className="glass-card py-3 active:scale-[0.97] disabled:opacity-80">
              <p className="font-display text-lg font-bold">{s.value}</p>
              <p className="text-xs text-muted-foreground">{s.label}</p>
            </button>
          ) : (
            <button key={s.label} type="button" onClick={() => setTab("aura")} className="glass-card py-3 active:scale-[0.97]">
              <p className="font-display text-lg font-bold">{s.value}</p>
              <p className="text-xs text-muted-foreground">{s.label}</p>
            </button>
          ))}
        </div>

        <div className="mt-4 flex gap-2">
          {isSelf ? (
            <Button variant="outline" onClick={() => setSheet("settings")} className="h-11 flex-1">
              {tr("profile.edit")}
            </Button>
          ) : (
            <>
              {!isBlocked && <VibeWithButton username={viewedHandle} />}
              <Button variant="outline" className="flex min-w-0 flex-1" onClick={() => void navigate({ to: "/messages", search: { to: viewedHandle } })}>
                <MessageCircle className="h-4 w-4 shrink-0" />
                <span className="truncate">{tr("profile.message")}</span>
              </Button>
            </>
          )}
          <Button variant="outline" onClick={() => setQrOpen(true)}
            aria-label="Share QR"
            className="grid w-11 shrink-0 place-items-center rounded-xl border border-glass-border tap active:tap-active"
          >
            <QrCode className="h-4 w-4" />
          </Button>
          {!isSelf && viewed && <SafetyMenu userId={viewed.id} username={viewedHandle} triggerClassName="h-auto w-11 rounded-xl border-glass-border" />}
          {isSelf && (
            <Button variant="outline"
              onClick={() => setSheet("settings")}
              aria-label="Settings"
              className="grid w-11 shrink-0 place-items-center rounded-xl border border-glass-border tap active:tap-active"
            >
              <Settings className="h-4 w-4" />
            </Button>
          )}
        </div>

        {isSelf && (
          <div className="mt-4 space-y-2" aria-label="Premium and creator tools">
            <button
              onClick={() => setSheet("prime")}
              className="settings-banner settings-banner-platinum flex w-full items-center gap-3 rounded-2xl p-3 text-left tap active:tap-active"
            >
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-gold"><Crown className="h-5 w-5 text-background" /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold">VYZUN Platinum Pass</span>
                <span className="block text-[11px] text-muted-foreground">$19.99 – $49.99/mo · VIP Halo, boosts, priority reveals</span>
              </span>
              <span aria-hidden className="text-gold">›</span>
            </button>
            <button
              onClick={() => setSheet("creator")}
              className="settings-banner settings-banner-creator flex w-full items-center gap-3 rounded-2xl p-3 text-left tap active:tap-active"
            >
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-vyzun"><Wallet2 className="h-5 w-5 text-primary-foreground" /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold">{tr("profile.creatorDashboard")}</span>
                <span className="block text-[11px] text-muted-foreground">{tr("profile.creatorHint")}</span>
              </span>
              <span aria-hidden className="text-cyan">›</span>
            </button>
          </div>
        )}
      </header>

      <main className="mx-auto mt-6 max-w-lg px-5">
        {isSelf && <section className="mb-5 border-y border-glass-border py-3">
          <h2 className="flex items-center gap-2 font-display text-lg font-semibold"><Crown className="h-5 w-5 text-gold" />{tr("profile.trophies")}</h2>
          <div className="mt-3 grid grid-cols-3 gap-2.5" role="list" aria-label="Trophy badges">
            {[{ name: "Virtual Crown", price: "$49", icon: Crown }, { name: "Private Jet", price: "$199", icon: Plane }, { name: "Diamond Aura", price: "$499", icon: Gem }].map(({ name, price, icon: Icon }) => (
              <button
                key={name}
                type="button"
                role="listitem"
                aria-label={`${name} · ${price}`}
                onClick={() => setPaid({ title: name, price, description: `Send a ${name} digital gift to an eligible creator. No physical item. Gifts appear only after verified payment.` })}
                className="trophy-tile flex h-20 min-w-0 flex-col items-center justify-center gap-2 rounded-2xl px-1.5 text-center tap active:tap-active"
              >
                <Icon className="h-7 w-7" strokeWidth={2} />
                <span className="w-full truncate text-xs font-medium">{name}</span>
              </button>
            ))}
          </div>
        </section>}
        <div className="flex gap-2">
          {(["posts", "reels", "aura"] as const).map((t) => (
            <Button variant="outline"
              key={t}
              onClick={() => setTab(t)}
              className={cn(
                "flex-1 rounded-xl border border-glass-border py-2 text-sm capitalize tap active:tap-active",
                tab === t && "bg-gradient-vyzun text-primary-foreground",
              )}
            >
              {t === "aura" ? tr("profile.auraCards") : t === "posts" ? tr("profile.posts") : tr("profile.reels")}
            </Button>
          ))}
        </div>

        {tab === "posts" && !!posts.data?.length && (
          <div className="mt-4 grid grid-cols-3 gap-1.5" role="list" aria-label="Posts">
            {posts.data.map(post => (
              <button key={post.id} role="listitem" type="button" onClick={() => setOpenPost(post)} aria-label={post.body ? `Open post: ${post.body.slice(0, 40)}` : "Open post"} className="glass-card relative aspect-square overflow-hidden rounded-xl p-0 text-left">
                {post.image ? <img src={post.image} alt="" loading="lazy" className="h-full w-full object-cover" /> : post.video ? <video src={`${post.video}#t=0.1`} muted playsInline preload="metadata" className="h-full w-full object-cover" /> : <span className="line-clamp-5 block break-words p-2.5 text-xs">{post.body}</span>}
                {post.video && <Video className="absolute right-1.5 top-1.5 h-4 w-4 text-primary-foreground drop-shadow" />}
              </button>
            ))}
          </div>
        )}
        {tab === "posts" && posts.isLoading && <div className="mt-4 grid grid-cols-3 gap-1.5">{[0,1,2].map(i => <span key={i} className="vz-shimmer aspect-square rounded-xl" />)}</div>}
        {tab === "posts" && !posts.isLoading && !posts.data?.length && <div className="flex flex-col items-center gap-3 py-8 text-center"><MessageCircle className="h-8 w-8 text-cyan" /><p className="text-sm text-muted-foreground">{tr("profile.postsEmpty")}</p><Button asChild className="bg-gradient-vyzun"><Link to="/secrets" search={{ tab: "feed" }}>{tr("profile.openFeed")}</Link></Button></div>}

        {tab === "reels" && !!reels.data?.length && (
          <div className="mt-4 grid grid-cols-3 gap-1.5" role="list" aria-label="Reels">
            {reels.data.map((r) => (
              <Link key={r.id} role="listitem" to="/reels" search={{ reel: r.id }} className="relative aspect-[9/16] overflow-hidden rounded-xl border border-glass-border bg-muted">
                {r.thumbnail_url ? <img src={r.thumbnail_url} alt={r.caption || "Reel"} loading="lazy" className="h-full w-full object-cover" /> : r.video_url ? <video src={r.video_url} muted playsInline preload="metadata" className="h-full w-full object-cover" /> : <Video className="m-auto h-6 w-6 text-cyan" />}
                {r.moderation_state !== "approved" && <span className="absolute inset-x-1 bottom-1 rounded-md bg-background/80 px-1 py-0.5 text-center text-[9px] font-semibold">In review</span>}
              </Link>
            ))}
          </div>
        )}
        {tab === "reels" && !reels.data?.length && (
          <div className="mt-4 flex flex-col items-center gap-3 py-8 text-center">
            <Video className="h-8 w-8 text-cyan" /><p className="text-sm text-muted-foreground">{tr("profile.reelsEmpty")}</p>
            {isSelf && <Button className="bg-gradient-vyzun" onClick={() => setStudioOpen(true)}>+ Create Reel</Button>}
          </div>
        )}

        {tab === "aura" && (
          <div className="mt-4 space-y-2">
            {auraCards.length === 0 && (
              <div className="flex flex-col items-center gap-3 py-8 text-center"><Sparkles className="h-8 w-8 text-magenta" /><p className="text-sm text-muted-foreground">{tr("profile.noAura")}</p>{isSelf && <Button asChild className="bg-gradient-vyzun"><Link to="/">{tr("profile.scanNow")}</Link></Button>}</div>
            )}
            {auraCards.map((c) => (
              <div key={c.id} className="glass-card flex items-center gap-3 p-4">
                <Sparkles className="h-5 w-5 text-magenta" />
                <div>
                  <p className="text-sm font-medium">{c.headline}</p>
                  <p className="text-xs text-muted-foreground">
                    {c.rarity} · score {c.score} · top {c.percentile}%
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === "aura" && isSelf && state.scans.length > 0 && (
          <div className="mt-4 space-y-2">
            {state.scans.length === 0 && (
              <div className="flex flex-col items-center gap-3 py-8 text-center"><Camera className="h-8 w-8 text-cyan" /><p className="text-sm text-muted-foreground">{tr("profile.noScans")}</p><Button asChild className="bg-gradient-vyzun"><Link to="/">{tr("scan.start")}</Link></Button></div>
            )}
            {state.scans.map((s) => (
              <div key={s.id} className="glass-card flex items-center justify-between p-4 text-sm">
                <span className="capitalize">{s.mode} scan</span>
                <span className="text-xs text-muted-foreground">
                  {new Date(s.createdAt).toLocaleDateString()}
                </span>
              </div>
            ))}
          </div>
        )}

      </main>

      <ActionDialog title={qrOpen ? "Your VYZUN QR" : null} description="Share your anonymous inbox." onClose={() => setQrOpen(false)}>{qrLink && <><div className="mx-auto rounded-lg bg-primary-foreground p-4"><QRCodeSVG value={qrLink} size={200} /></div><p className="text-gradient-secret truncate text-sm font-bold">vyzun.app/ask/@{u ?? cloud?.username ?? state.profile.username}</p><Button onClick={async () => { try { await navigator.clipboard.writeText(qrLink); setQrNotice("Link copied"); } catch { setQrNotice("Copy is unavailable. You can select the link above."); } }}>{tr("profile.copyLink")}</Button>{qrNotice && <p role="status" className="text-xs text-cyan">{qrNotice}</p>}</>}</ActionDialog>
      <VibeListSheet userId={viewed?.id} username={viewedHandle} kind={vibeList} myId={session?.user.id} onClose={() => setVibeList(null)} onKind={setVibeList} />
      <PrimeSheet open={sheet === "prime"} onClose={() => setSheet(null)} />
      <ReelStudio open={studioOpen} onClose={() => setStudioOpen(false)} />
      <PaidActionSheet action={paid} onClose={() => setPaid(null)} />
      <PostViewer post={openPost} author={viewedHandle} onClose={() => setOpenPost(null)} />
      <CreatorDashboardSheet open={sheet === "creator"} onClose={() => setSheet(null)} />
      <SettingsSheet
        open={sheet === "settings"}
        onClose={() => { setSheet(null); if (openSettings) void navigate({ to: "/profile", search: { u } , replace: true }); }}
        onOpenPrime={() => setSheet("prime")}
        onOpenCreator={() => setSheet("creator")}
      />

    </div>
  );
}
