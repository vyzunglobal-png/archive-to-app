import { toast } from "sonner";
import { Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { Check, Globe, Mail, Moon, Search, Shield, Smartphone, Sun, User } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { LANGUAGES, useT, useVyzun, type ThemeName } from "@/lib/vyzun-store";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";
import { claimProfile } from "@/lib/vyzun-account.functions";
import { Logo, Wordmark } from "./Logo";
import { cn } from "@/lib/utils";

type Step = "theme" | "language" | "auth" | "profile";

export function Onboarding() {
  const { state, update } = useVyzun();
  const t = useT();
  const claim = useServerFn(claimProfile);
  // Guests who choose "Sign in" from Settings come straight back to the sign-in step.
  const [step, setStep] = useState<Step>(state.profile.authMode === "guest" ? "auth" : "theme");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [emailMode, setEmailMode] = useState<"signin" | "signup">("signup");
  const [emailInfo, setEmailInfo] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [username, setUsername] = useState("");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  // Every sign-in problem also shows as a friendly toast so it is never missed below the fold.
  useEffect(() => { if (authError) toast.error(authError); }, [authError]);

  const langs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? LANGUAGES.filter((l) => l.label.toLowerCase().includes(q) || l.code.includes(q)) : LANGUAGES;
  }, [query]);

  function pickTheme(theme: ThemeName) {
    update({ theme });
    setStep("language");
  }

  async function finish(authMode: "guest" | "google" | "phone" | "email") {
    update((s) => ({ profile: { ...s.profile, authMode } }));
    if (authMode !== "guest") {
      // Returning users keep their existing username.
      const { data } = await supabase.auth.getSession();
      const uid = data.session?.user.id;
      if (uid) {
        const { data: existing } = await supabase.from("profiles").select("username").eq("id", uid).maybeSingle();
        if (existing?.username) {
          setUsername(existing.username);
          update(s => ({ onboarded: true, profile: { ...s.profile, username: existing.username, authMode } }));
          return;
        }
      }
    }
    setStep("profile");
  }

  // A returning OAuth or restored session must not get stranded on the sign-in screen.
  useEffect(() => {
    if (step !== "auth") return;
    let alive = true;
    void supabase.auth.getSession().then(async ({ data }) => {
      if (!alive || !data.session) return;
      const { data: existing } = await supabase.from("profiles").select("username,display_name").eq("id", data.session.user.id).maybeSingle();
      if (!alive || !existing) return;
      update(s => ({ onboarded: true, profile: { ...s.profile, username: existing.username, displayName: existing.display_name, authMode: "email" } }));
    });
    return () => { alive = false; };
  }, [step, update]);

  async function submitEmail() {
    const address = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) { setAuthError("Enter a valid email address."); return; }
    if (password.length < 8) { setAuthError("Passwords need at least 8 characters."); return; }
    setBusy(true);
    setAuthError(null);
    setEmailInfo(null);
    try {
      if (emailMode === "signin") {
        const { error } = await supabase.auth.signInWithPassword({ email: address, password });
        if (error) { setAuthError(error.message === "Invalid login credentials" ? "Wrong email or password." : error.message); return; }
        await finish("email");
        return;
      }
      const { data, error } = await supabase.auth.signUp({ email: address, password, options: { emailRedirectTo: window.location.origin } });
      if (error) { setAuthError(error.message); return; }
      if (data.session) { await finish("email"); return; }
      setEmailInfo(`Check ${address} and tap the confirmation link, then sign in here.`);
      setEmailMode("signin");
    } catch { setAuthError("Sign-in couldn't connect. Please try again."); }
    finally { setBusy(false); }
  }

  async function signInWithGoogle() {
    setBusy(true);
    setAuthError(null);
    try {
      const result = await lovable.auth.signInWithOAuth("google", {
        redirect_uri: window.location.origin,
      });
      if (result.error) {
        setAuthError("Google sign-in didn't complete. Please try again.");
        return;
      }
      if (result.redirected) return;
      await finish("google");
    } catch {
      setAuthError("Google sign-in is unavailable right now.");
    } finally {
      setBusy(false);
    }
  }

  async function sendOtp() {
    if (!/^\+[1-9]\d{7,14}$/.test(phone.replace(/[\s()-]/g, ""))) { setAuthError("Enter your phone number with its country code, such as +1."); return; }
    setBusy(true); setAuthError(null);
    try {
      const { error } = await supabase.auth.signInWithOtp({ phone: phone.replace(/[^\d+]/g, "") });
      if (error) { setAuthError(/sms|provider|phone/i.test(error.message) ? "Phone sign-in isn't available yet. Use Google or email for now." : error.message); return; }
      setOtpSent(true);
    } catch { setAuthError("Couldn't send the code. Check your connection and try again."); }
    finally { setBusy(false); }
  }

  async function verifyOtp() {
    setBusy(true);
    setAuthError(null);
    try {
    const { error } = await supabase.auth.verifyOtp({
      phone: phone.replace(/[^\d+]/g, ""),
      token: code,
      type: "sms",
    });
    setBusy(false);
    if (error) {
      setAuthError(error.message);
      return;
    }
    await finish("phone");
    } catch { setAuthError("Couldn't verify the code. Please try again."); }
    finally { setBusy(false); }
  }

  async function saveProfile() {
    const handle = (username || "vyzuner").replace(/[^a-z0-9_.]/gi, "").toLowerCase() || "vyzuner";
    const { data } = await supabase.auth.getSession();

    if (data.session) {
      setBusy(true);
      const res = await claim({
        data: {
          username: handle,
          displayName: handle,
          language: state.language,
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        },
      });
      setBusy(false);
      if (!res.ok) {
        setAuthError(
          res.error === "username_taken" ? "That username is taken." : "Couldn't save your profile.",
        );
        return;
      }
    }

    update((s) => ({
      onboarded: true,
      profile: { ...s.profile, username: handle, displayName: handle },
    }));
  }

  return (
    <div className="min-h-screen px-6 pb-16 pt-14">
      <header className="flex items-center gap-3">
        <Logo className="h-11 w-11" />
        <div>
          <Wordmark className="text-2xl" />
          <p className="text-xs text-muted-foreground">{t("onboarding.tagline")}</p>
        </div>
      </header>

      <div className="mx-auto mt-10 max-w-md">
        {step === "theme" && (
          <section className="anim-rise">
            <h1 className="text-2xl font-semibold">{t("onboarding.chooseTheme")}</h1>
            <p className="mt-1 text-sm text-muted-foreground">{t("onboarding.changeLater")}</p>
            <div className="mt-6 grid gap-4">
              <button onClick={() => pickTheme("dark-neon")} className="glass-card tap active:tap-active p-5 text-left">
                <Moon className="mb-3 h-6 w-6 text-cyan" />
                <p className="font-display text-lg font-semibold">🌙 Dark Neon</p>
                <p className="text-sm text-muted-foreground">Obsidian glass, cyan → purple → pink glow.</p>
              </button>
              <button onClick={() => pickTheme("light-glass")} className="glass-card tap active:tap-active p-5 text-left">
                <Sun className="mb-3 h-6 w-6 text-magenta" />
                <p className="font-display text-lg font-semibold">☀️ Light Glass</p>
                <p className="text-sm text-muted-foreground">Bright frosted surfaces, same VYZUN gradient.</p>
              </button>
            </div>
          </section>
        )}

        {step === "language" && (
          <section className="anim-rise">
            <h1 className="text-2xl font-semibold">{t("onboarding.chooseLanguage")}</h1>
            <div className="neon-search mt-4 flex items-center gap-2 px-4 py-3">
              <Search className="h-4 w-4 text-muted-foreground" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t("settings.searchLanguages")}
                aria-label={t("settings.searchLanguages")}
                className="w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
              />
            </div>
            <div className="mt-4 max-h-[46vh] space-y-2 overflow-y-auto pr-1">
              {langs.map((l) => (
                <button
                  key={l.code}
                  onClick={() => update({ language: l.code })}
                  className={cn(
                    "flex w-full items-center justify-between rounded-xl border border-glass-border px-4 py-3 text-sm tap active:tap-active",
                    state.language === l.code && "bg-gradient-vyzun text-primary-foreground",
                  )}
                >
                  <span className="flex items-center gap-2">
                    <Globe className="h-4 w-4 opacity-70" />
                    {l.label}
                  </span>
                  {state.language === l.code && <Check className="h-4 w-4" />}
                </button>
              ))}
              {langs.length === 0 && (
                <p className="py-6 text-center text-sm text-muted-foreground">No language matches “{query}”.</p>
              )}
            </div>
            <button
              onClick={() => setStep("auth")}
              className="mt-6 w-full rounded-xl bg-gradient-vyzun py-3 font-semibold text-primary-foreground tap active:tap-active"
            >
              Continue
            </button>
          </section>
        )}

        {step === "auth" && (
          <section className="anim-rise">
            <h1 className="text-2xl font-semibold">{t("onboarding.join")}</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Sign in later if you prefer — guest mode works fully on this device.
            </p>
            <div className="mt-6 space-y-3">
              <button
                onClick={signInWithGoogle}
                disabled={busy}
                className="glass-card flex w-full items-center gap-3 px-5 py-4 text-left tap active:tap-active disabled:opacity-60"
              >
                <Shield className="h-5 w-5 text-cyan" />
                <span>
                  <span className="block font-medium">{t("onboarding.google")}</span>
                  <span className="text-xs text-muted-foreground">{t("onboarding.secure")}</span>
                </span>
              </button>

              <form
                onSubmit={(e) => { e.preventDefault(); void submitEmail(); }}
                className="glass-card space-y-3 px-5 py-4"
              >
                <span className="flex items-center gap-3 text-sm font-medium">
                  <Mail className="h-5 w-5 text-magenta" /> {emailMode === "signup" ? "Create account with Email" : "Sign in with Email"}
                </span>
                <input
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  aria-label="Email address"
                  className="w-full rounded-xl border border-glass-border bg-transparent px-3 py-2 text-sm outline-none placeholder:text-muted-foreground"
                />
                <input
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  type="password"
                  autoComplete={emailMode === "signup" ? "new-password" : "current-password"}
                  placeholder="Password (8+ characters)"
                  aria-label="Password"
                  className="w-full rounded-xl border border-glass-border bg-transparent px-3 py-2 text-sm outline-none placeholder:text-muted-foreground"
                />
                <button
                  type="submit"
                  disabled={busy || !email.trim() || !password}
                  className="w-full rounded-xl border border-glass-border py-2.5 text-sm font-semibold tap active:tap-active disabled:opacity-60"
                >
                  {emailMode === "signup" ? "Create account" : "Sign in"}
                </button>
                {emailInfo && <p role="status" className="text-xs text-cyan">{emailInfo}</p>}
                <button
                  type="button"
                  onClick={() => { setEmailMode((m) => (m === "signup" ? "signin" : "signup")); setAuthError(null); }}
                  className="w-full text-xs text-muted-foreground"
                >
                  {emailMode === "signup" ? "Already have an account? Sign in" : "New here? Create an account"}
                </button>
              </form>

              {otpSent ? (
                <div className="glass-card space-y-3 px-5 py-4">
                  <p className="text-sm font-medium">Enter the 6-digit code sent to {phone}</p>
                  <input
                    value={code}
                    onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    inputMode="numeric"
                    placeholder="123456"
                    aria-label="One-time code"
                    className="w-full rounded-xl border border-glass-border bg-transparent px-3 py-2 text-sm outline-none tracking-[0.4em] placeholder:text-muted-foreground"
                  />
                  <button
                    onClick={verifyOtp}
                    disabled={busy || code.length < 6}
                    className="w-full rounded-xl bg-gradient-vyzun py-2.5 font-semibold text-primary-foreground tap active:tap-active disabled:opacity-60"
                  >
                    Verify code
                  </button>
                  <button
                    onClick={() => {
                      setOtpSent(false);
                      setCode("");
                    }}
                    className="w-full text-xs text-muted-foreground"
                  >
                    Use a different number
                  </button>
                </div>
              ) : (
                <div className="glass-card space-y-3 px-5 py-4">
                  <span className="flex items-center gap-3 text-sm font-medium">
                    <Smartphone className="h-5 w-5 text-violet" /> Continue with Phone / OTP
                  </span>
                  <input
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    inputMode="tel"
                    placeholder="+91 98765 43210"
                    aria-label="Phone number in international format"
                    className="w-full rounded-xl border border-glass-border bg-transparent px-3 py-2 text-sm outline-none placeholder:text-muted-foreground"
                  />
                  <button
                    onClick={sendOtp}
                    disabled={busy || phone.trim().length < 8}
                    className="w-full rounded-xl border border-glass-border py-2.5 text-sm font-semibold tap active:tap-active disabled:opacity-60"
                  >
                    Send code
                  </button>
                </div>
              )}

              {authError && (
                <p role="alert" className="text-xs text-destructive">
                  {authError}
                </p>
              )}

              <button
                onClick={() => void finish("guest")}
                className="w-full rounded-xl bg-gradient-vyzun py-3 font-semibold text-primary-foreground tap active:tap-active"
              >
                Continue as Guest
              </button>
              <p className="text-center text-[11px] text-muted-foreground">
                Guest mode keeps your scans, Aura Cards and preferences on this device and syncs
                supported data once you sign in.
              </p>
              <p className="text-center text-[11px] text-muted-foreground">
                {t("onboarding.agree")}{" "}
                <Link to="/terms" className="font-semibold text-cyan underline-offset-2 hover:underline">{t("settings.terms")}</Link>
                {" · "}
                <Link to="/privacy" className="font-semibold text-cyan underline-offset-2 hover:underline">{t("settings.privacyPolicy")}</Link>
              </p>
            </div>
          </section>
        )}

        {step === "profile" && (
          <section className="anim-rise">
            <h1 className="text-2xl font-semibold">{t("onboarding.pickUsername")}</h1>
            <div className="glass-card mt-4 flex items-center gap-2 px-4 py-3">
              <User className="h-4 w-4 text-muted-foreground" />
              <span className="text-muted-foreground">@</span>
              <input
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="yourname"
                aria-label="Username"
                className="w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
              />
            </div>
            <button
              onClick={saveProfile}
              className="mt-6 w-full rounded-xl bg-gradient-vyzun py-3 font-semibold text-primary-foreground tap active:tap-active"
            >
              Enter SCAN
            </button>
          </section>
        )}
      </div>
    </div>
  );
}
