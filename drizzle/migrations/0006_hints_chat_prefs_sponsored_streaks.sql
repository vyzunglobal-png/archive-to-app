-- 1. Hide anonymous authors
ALTER TABLE public.vibe_feed ADD COLUMN public_author_id uuid GENERATED ALWAYS AS (CASE WHEN is_anonymous THEN NULL ELSE author_id END) STORED;
CREATE INDEX vibe_feed_public_author_idx ON public.vibe_feed (public_author_id, created_at DESC) WHERE public_author_id IS NOT NULL;
REVOKE SELECT ON public.vibe_feed FROM anon, authenticated;
GRANT SELECT (id, public_author_id, is_anonymous, body, image_url, video_url, media_path, media_bucket, moderation_state, created_at) ON public.vibe_feed TO anon, authenticated;

-- Anonymous uploads go to an anon/ folder so the file path never contains the uploader id
CREATE POLICY "anon media upload" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id IN ('posts','reel-media') AND (storage.foldername(name))[1] = 'anon' AND owner_id = (select auth.uid())::text);
CREATE POLICY "anon media delete own" ON storage.objects FOR DELETE TO authenticated USING (bucket_id IN ('posts','reel-media') AND (storage.foldername(name))[1] = 'anon' AND owner_id = (select auth.uid())::text);

-- 2. Unlocked hints
CREATE TABLE public.unlocked_hints (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  viewer_id uuid NOT NULL,
  target_kind text NOT NULL CHECK (target_kind IN ('secret','post')),
  target_id uuid NOT NULL,
  tier smallint NOT NULL CHECK (tier BETWEEN 1 AND 3),
  source text NOT NULL CHECK (source IN ('ad','payment')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (viewer_id, target_kind, target_id, tier)
);
GRANT SELECT ON public.unlocked_hints TO authenticated;
GRANT ALL ON public.unlocked_hints TO service_role;
ALTER TABLE public.unlocked_hints ENABLE ROW LEVEL SECURITY;
CREATE POLICY "hints own read" ON public.unlocked_hints FOR SELECT TO authenticated USING (viewer_id = (select auth.uid()));

CREATE TABLE public.rewarded_ad_views (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  viewer_id uuid NOT NULL,
  target_kind text NOT NULL,
  target_id uuid NOT NULL,
  tier smallint NOT NULL,
  started_at timestamptz NOT NULL DEFAULT now(),
  claimed_at timestamptz
);
CREATE INDEX rewarded_ad_views_viewer_idx ON public.rewarded_ad_views (viewer_id, started_at DESC);
GRANT ALL ON public.rewarded_ad_views TO service_role;
ALTER TABLE public.rewarded_ad_views ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.hint_sender(_kind text, _target uuid)
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE
    WHEN _kind = 'secret' THEN (SELECT m.sender_id FROM public.secret_messages m WHERE m.id = _target AND m.recipient_id = (select auth.uid()) AND m.is_hidden = false)
    WHEN _kind = 'post' THEN (SELECT p.author_id FROM public.vibe_feed p WHERE p.id = _target AND p.is_anonymous AND p.moderation_state <> 'removed' AND p.author_id <> (select auth.uid()))
  END
$$;
REVOKE ALL ON FUNCTION public.hint_sender(text, uuid) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.hint_sender(text, uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.start_rewarded_ad(_kind text, _target uuid, _tier smallint)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _id uuid; _uid uuid := auth.uid();
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'Sign in to unlock hints'; END IF;
  IF _tier NOT BETWEEN 1 AND 3 OR _kind NOT IN ('secret','post') THEN RAISE EXCEPTION 'Invalid hint'; END IF;
  IF public.hint_sender(_kind, _target) IS NULL THEN RAISE EXCEPTION 'Hints are not available for this message'; END IF;
  IF (SELECT count(*) FROM public.rewarded_ad_views WHERE viewer_id = _uid AND started_at > now() - interval '1 hour') >= 20 THEN RAISE EXCEPTION 'Reward video limit reached. Try again later.'; END IF;
  INSERT INTO public.rewarded_ad_views (viewer_id, target_kind, target_id, tier) VALUES (_uid, _kind, _target, _tier) RETURNING id INTO _id;
  RETURN _id;
END $$;

CREATE OR REPLACE FUNCTION public.claim_rewarded_ad(_view uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v public.rewarded_ad_views;
BEGIN
  SELECT * INTO v FROM public.rewarded_ad_views WHERE id = _view AND viewer_id = auth.uid() FOR UPDATE;
  IF v.id IS NULL THEN RAISE EXCEPTION 'Video not found'; END IF;
  IF v.claimed_at IS NOT NULL THEN RETURN; END IF;
  IF now() - v.started_at < interval '15 seconds' THEN RAISE EXCEPTION 'Watch the full video to unlock'; END IF;
  UPDATE public.rewarded_ad_views SET claimed_at = now() WHERE id = v.id;
  INSERT INTO public.unlocked_hints (viewer_id, target_kind, target_id, tier, source) VALUES (v.viewer_id, v.target_kind, v.target_id, v.tier, 'ad') ON CONFLICT DO NOTHING;
END $$;

CREATE OR REPLACE FUNCTION public.reveal_hints(_kind text, _target uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE _uid uuid := auth.uid(); _sender uuid; _tiers smallint[]; p public.profiles; _ig text; _mutual text[]; _out jsonb := '{}'::jsonb;
BEGIN
  IF _uid IS NULL THEN RETURN jsonb_build_object('available', false, 'tiers', '[]'::jsonb); END IF;
  _sender := public.hint_sender(_kind, _target);
  IF _sender IS NULL THEN RETURN jsonb_build_object('available', false, 'tiers', '[]'::jsonb); END IF;
  SELECT coalesce(array_agg(tier ORDER BY tier), '{}') INTO _tiers FROM public.unlocked_hints WHERE viewer_id = _uid AND target_kind = _kind AND target_id = _target;
  SELECT * INTO p FROM public.profiles WHERE id = _sender;
  IF 1 = ANY(_tiers) THEN
    _out := _out || jsonb_build_object('major', nullif(p.metadata->>'major',''), 'zodiac', nullif(p.metadata->>'zodiac',''));
  END IF;
  IF 2 = ANY(_tiers) THEN
    SELECT coalesce(array_agg(pr.username ORDER BY pr.username), '{}') INTO _mutual FROM public.social_connections a
      JOIN public.social_connections b ON b.following_id = a.following_id AND b.follower_id = _sender AND b.state = 'active'
      JOIN public.profiles pr ON pr.id = a.following_id
      WHERE a.follower_id = _uid AND a.state = 'active';
    _ig := nullif(regexp_replace(coalesce(p.metadata->>'instagram',''), '^@', ''), '');
    _out := _out || jsonb_build_object('mutual_count', coalesce(array_length(_mutual,1),0), 'mutual_names', to_jsonb(_mutual[1:3]),
      'instagram', CASE WHEN _ig IS NULL THEN NULL WHEN length(_ig) <= 2 THEN '@' || left(_ig,1) || '****' ELSE '@' || left(_ig,1) || '****' || right(_ig,1) END);
  END IF;
  IF 3 = ANY(_tiers) THEN
    _out := _out || jsonb_build_object('zone', nullif(coalesce(p.metadata->>'campus_zone', p.metadata->>'city'),''), 'avatar_url', p.avatar_url);
  END IF;
  RETURN jsonb_build_object('available', true, 'tiers', to_jsonb(_tiers), 'data', _out);
END $$;
REVOKE ALL ON FUNCTION public.start_rewarded_ad(text, uuid, smallint) FROM public, anon;
REVOKE ALL ON FUNCTION public.claim_rewarded_ad(uuid) FROM public, anon;
REVOKE ALL ON FUNCTION public.reveal_hints(text, uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.start_rewarded_ad(text, uuid, smallint) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.claim_rewarded_ad(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.reveal_hints(text, uuid) TO authenticated, service_role;

-- 3. Profile posts (public ones only)
CREATE OR REPLACE FUNCTION public.profile_posts(_user_id uuid)
RETURNS TABLE(id uuid, body text, image_url text, video_url text, media_path text, media_bucket text, created_at timestamptz)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public AS $$
  SELECT p.id, p.body, p.image_url, p.video_url, p.media_path, p.media_bucket, p.created_at FROM public.vibe_feed p
  WHERE p.public_author_id = _user_id AND p.moderation_state <> 'removed' ORDER BY p.created_at DESC LIMIT 60
$$;
GRANT EXECUTE ON FUNCTION public.profile_posts(uuid) TO anon, authenticated, service_role;

-- 4. Per-person chat settings
CREATE TABLE public.chat_preferences (
  user_id uuid NOT NULL,
  chat_id uuid NOT NULL REFERENCES public.chats(id) ON DELETE CASCADE,
  muted boolean NOT NULL DEFAULT false,
  pinned_at timestamptz,
  archived boolean NOT NULL DEFAULT false,
  cleared_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, chat_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.chat_preferences TO authenticated;
GRANT ALL ON public.chat_preferences TO service_role;
ALTER TABLE public.chat_preferences ENABLE ROW LEVEL SECURITY;
CREATE POLICY "chat prefs own" ON public.chat_preferences FOR ALL TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()) AND public.is_chat_member(chat_id, (select auth.uid())));
CREATE TRIGGER chat_preferences_updated BEFORE UPDATE ON public.chat_preferences FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.skip_muted_chat_notifications()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.category = 'message' AND EXISTS (SELECT 1 FROM public.chat_preferences c WHERE c.user_id = NEW.user_id AND c.muted AND c.chat_id::text = NEW.payload->>'chat_id') THEN RETURN NULL; END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.skip_muted_chat_notifications() FROM public, anon, authenticated;
CREATE TRIGGER notifications_skip_muted BEFORE INSERT ON public.notifications FOR EACH ROW EXECUTE FUNCTION public.skip_muted_chat_notifications();

-- 5. Chat attachments (Reel / Aura cards)
ALTER TABLE public.chat_messages ADD COLUMN attachment jsonb;

-- 6. Sponsored vibes
CREATE TABLE public.sponsored_vibes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_name text NOT NULL,
  brand_avatar_url text,
  body text NOT NULL,
  image_url text,
  cta_label text,
  cta_url text,
  is_active boolean NOT NULL DEFAULT true,
  starts_at timestamptz,
  ends_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.sponsored_vibes TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.sponsored_vibes TO authenticated;
GRANT ALL ON public.sponsored_vibes TO service_role;
ALTER TABLE public.sponsored_vibes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "sponsored vibes read" ON public.sponsored_vibes FOR SELECT USING (is_active);
CREATE POLICY "sponsored vibes admin" ON public.sponsored_vibes FOR ALL TO authenticated USING (public.has_role((select auth.uid()),'admin')) WITH CHECK (public.has_role((select auth.uid()),'admin'));

-- 7. Aura streaks
CREATE TABLE public.aura_streaks (
  user_id uuid PRIMARY KEY,
  streak integer NOT NULL DEFAULT 0,
  last_day date,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.aura_streaks TO authenticated;
GRANT ALL ON public.aura_streaks TO service_role;
ALTER TABLE public.aura_streaks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "streak own read" ON public.aura_streaks FOR SELECT TO authenticated USING (user_id = (select auth.uid()));

CREATE OR REPLACE FUNCTION public.bump_aura_streak(_day date)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _uid uuid := auth.uid(); s public.aura_streaks;
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  IF _day NOT BETWEEN (now() AT TIME ZONE 'UTC')::date - 1 AND (now() AT TIME ZONE 'UTC')::date + 1 THEN RAISE EXCEPTION 'Invalid day'; END IF;
  SELECT * INTO s FROM public.aura_streaks WHERE user_id = _uid FOR UPDATE;
  IF s.user_id IS NULL THEN INSERT INTO public.aura_streaks (user_id, streak, last_day) VALUES (_uid, 1, _day); RETURN 1; END IF;
  IF s.last_day IS NOT NULL AND _day <= s.last_day THEN RETURN s.streak; END IF;
  UPDATE public.aura_streaks SET streak = CASE WHEN s.last_day = _day - 1 THEN s.streak + 1 ELSE 1 END, last_day = _day, updated_at = now() WHERE user_id = _uid RETURNING streak INTO s.streak;
  RETURN s.streak;
END $$;
REVOKE ALL ON FUNCTION public.bump_aura_streak(date) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.bump_aura_streak(date) TO authenticated, service_role;