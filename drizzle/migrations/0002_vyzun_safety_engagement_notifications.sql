CREATE OR REPLACE FUNCTION public.contains_blocked_words(_text text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT coalesce(translate(lower(_text), '013457@$!', 'oieastasi'), '') ~*
    ('\m(f+u+c+k+\w*|motherf\w*|sh+i+t+(s|ty|tier|ting|head\w*|hole\w*)?|bullshit\w*|b+i+t+c+h+(es|y|ing)?|cunts?|dick(s|head\w*)?|cocks?|puss(y|ies)|assholes?|bastards?|whores?|sluts?|slutty|porn\w*|nudes?|nudity|blowjobs?|handjobs?|dildos?|rape|raped|rapes|raping|rapists?|nigg\w*|nigas?|fags?|faggots?|retard\w*|kys|chinks?|spics?|kikes?|trann(y|ies)|wetbacks?)\M'
     || '|kill\s+(yo)?ur\s*self')
$$;

CREATE OR REPLACE FUNCTION public.guard_blocked_words()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  col text;
  val text;
BEGIN
  FOREACH col IN ARRAY TG_ARGV LOOP
    val := to_jsonb(NEW) ->> col;
    IF val IS NULL THEN CONTINUE; END IF;
    IF TG_OP = 'UPDATE' AND (to_jsonb(OLD) ->> col) IS NOT DISTINCT FROM val THEN CONTINUE; END IF;
    IF public.contains_blocked_words(val) THEN
      RAISE EXCEPTION 'profanity_blocked' USING ERRCODE = 'P0001', HINT = 'Please keep it clean.';
    END IF;
  END LOOP;
  RETURN NEW;
END
$$;

CREATE OR REPLACE FUNCTION public.enforce_rate_limit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid uuid;
  n integer;
  lim integer := TG_ARGV[1]::integer;
  secs integer := TG_ARGV[2]::integer;
BEGIN
  uid := nullif(to_jsonb(NEW) ->> TG_ARGV[0], '')::uuid;
  IF uid IS NULL THEN RETURN NEW; END IF;
  EXECUTE format('SELECT count(*) FROM %I.%I WHERE %I = $1 AND created_at > now() - make_interval(secs => $2)', TG_TABLE_SCHEMA, TG_TABLE_NAME, TG_ARGV[0])
    INTO n USING uid, secs;
  IF n >= lim THEN
    RAISE EXCEPTION 'rate_limited' USING ERRCODE = 'P0001', HINT = 'Slow down and try again in a minute.';
  END IF;
  RETURN NEW;
END
$$;

CREATE OR REPLACE FUNCTION public.guard_chat_block()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.chat_participants p
    JOIN public.user_restrictions r ON r.kind = 'block'
      AND ((r.user_id = p.user_id AND r.target_id = NEW.sender_id) OR (r.user_id = NEW.sender_id AND r.target_id = p.user_id))
    WHERE p.chat_id = NEW.chat_id AND p.user_id <> NEW.sender_id
  ) THEN
    RAISE EXCEPTION 'blocked' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END
$$;

DROP TRIGGER IF EXISTS profiles_blocked_words ON public.profiles;
CREATE TRIGGER profiles_blocked_words BEFORE UPDATE OF bio, display_name, username ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.guard_blocked_words('bio', 'display_name', 'username');
DROP TRIGGER IF EXISTS reel_comments_blocked_words ON public.reel_comments;
CREATE TRIGGER reel_comments_blocked_words BEFORE INSERT OR UPDATE OF body ON public.reel_comments
  FOR EACH ROW EXECUTE FUNCTION public.guard_blocked_words('body');
DROP TRIGGER IF EXISTS secret_messages_blocked_words ON public.secret_messages;
CREATE TRIGGER secret_messages_blocked_words BEFORE INSERT ON public.secret_messages
  FOR EACH ROW EXECUTE FUNCTION public.guard_blocked_words('body');
DROP TRIGGER IF EXISTS secret_replies_blocked_words ON public.secret_replies;
CREATE TRIGGER secret_replies_blocked_words BEFORE INSERT ON public.secret_replies
  FOR EACH ROW EXECUTE FUNCTION public.guard_blocked_words('body');
DROP TRIGGER IF EXISTS vibe_feed_blocked_words ON public.vibe_feed;
CREATE TRIGGER vibe_feed_blocked_words BEFORE INSERT ON public.vibe_feed
  FOR EACH ROW EXECUTE FUNCTION public.guard_blocked_words('body');

DROP TRIGGER IF EXISTS chat_messages_rate_limit ON public.chat_messages;
CREATE TRIGGER chat_messages_rate_limit BEFORE INSERT ON public.chat_messages
  FOR EACH ROW EXECUTE FUNCTION public.enforce_rate_limit('sender_id', '30', '60');
DROP TRIGGER IF EXISTS reel_comments_rate_limit ON public.reel_comments;
CREATE TRIGGER reel_comments_rate_limit BEFORE INSERT ON public.reel_comments
  FOR EACH ROW EXECUTE FUNCTION public.enforce_rate_limit('user_id', '10', '60');
DROP TRIGGER IF EXISTS secret_messages_rate_limit ON public.secret_messages;
CREATE TRIGGER secret_messages_rate_limit BEFORE INSERT ON public.secret_messages
  FOR EACH ROW EXECUTE FUNCTION public.enforce_rate_limit('sender_id', '5', '60');
DROP TRIGGER IF EXISTS reports_rate_limit ON public.reports;
CREATE TRIGGER reports_rate_limit BEFORE INSERT ON public.reports
  FOR EACH ROW EXECUTE FUNCTION public.enforce_rate_limit('reporter_id', '5', '60');

DROP TRIGGER IF EXISTS chat_messages_block_guard ON public.chat_messages;
CREATE TRIGGER chat_messages_block_guard BEFORE INSERT ON public.chat_messages
  FOR EACH ROW EXECUTE FUNCTION public.guard_chat_block();

CREATE INDEX IF NOT EXISTS reports_reporter_time_idx ON public.reports (reporter_id, created_at DESC);
CREATE INDEX IF NOT EXISTS secret_messages_sender_time_idx ON public.secret_messages (sender_id, created_at DESC);
CREATE INDEX IF NOT EXISTS creator_challenges_created_by_idx ON public.creator_challenges (created_by);
CREATE INDEX IF NOT EXISTS calls_chat_idx ON public.calls (chat_id);
CREATE INDEX IF NOT EXISTS affiliate_conversions_product_idx ON public.affiliate_conversions (product_id);
CREATE INDEX IF NOT EXISTS fan_subscriptions_creator_idx ON public.fan_subscriptions (creator_id);
CREATE INDEX IF NOT EXISTS creator_tiers_creator_idx ON public.creator_tiers (creator_id);
CREATE INDEX IF NOT EXISTS paid_interactions_creator_idx ON public.paid_interactions (creator_id);
CREATE INDEX IF NOT EXISTS paid_interactions_buyer_idx ON public.paid_interactions (buyer_id);
CREATE INDEX IF NOT EXISTS paid_interactions_payment_idx ON public.paid_interactions (payment_id);
CREATE INDEX IF NOT EXISTS brand_campaigns_owner_idx ON public.brand_campaigns (brand_owner_id);
CREATE INDEX IF NOT EXISTS campaign_applications_creator_idx ON public.campaign_applications (creator_id);
CREATE INDEX IF NOT EXISTS campaign_applications_reel_idx ON public.campaign_applications (submission_reel_id);
CREATE INDEX IF NOT EXISTS affiliate_products_creator_idx ON public.affiliate_products (creator_id);
CREATE INDEX IF NOT EXISTS challenge_submissions_creator_idx ON public.challenge_submissions (creator_id);
CREATE INDEX IF NOT EXISTS challenge_submissions_reel_idx ON public.challenge_submissions (reel_id);
CREATE INDEX IF NOT EXISTS sponsored_content_campaign_idx ON public.sponsored_content (campaign_id);
CREATE INDEX IF NOT EXISTS sponsored_content_reel_idx ON public.sponsored_content (reel_id);
CREATE INDEX IF NOT EXISTS verification_requests_user_idx ON public.verification_requests (user_id);
CREATE INDEX IF NOT EXISTS moderation_actions_report_idx ON public.moderation_actions (report_id);
CREATE INDEX IF NOT EXISTS moderation_actions_moderator_idx ON public.moderation_actions (moderator_id);
CREATE INDEX IF NOT EXISTS moderation_actions_affected_idx ON public.moderation_actions (affected_user_id);
CREATE INDEX IF NOT EXISTS appeals_action_idx ON public.appeals (action_id);
CREATE INDEX IF NOT EXISTS appeals_user_idx ON public.appeals (user_id);

ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;

CREATE TABLE public.reel_fires (
  reel_id uuid NOT NULL REFERENCES public.reels(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (reel_id, user_id)
);
GRANT SELECT, INSERT, DELETE ON public.reel_fires TO authenticated;
GRANT ALL ON public.reel_fires TO service_role;
ALTER TABLE public.reel_fires ENABLE ROW LEVEL SECURITY;
CREATE POLICY "fires read own" ON public.reel_fires FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "fires add own" ON public.reel_fires FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY "fires remove own" ON public.reel_fires FOR DELETE TO authenticated USING (user_id = auth.uid());
CREATE INDEX reel_fires_user_idx ON public.reel_fires (user_id);

CREATE TABLE public.reel_shares (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reel_id uuid NOT NULL REFERENCES public.reels(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  channel text NOT NULL DEFAULT 'link' CHECK (char_length(channel) <= 20),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.reel_shares TO authenticated;
GRANT ALL ON public.reel_shares TO service_role;
ALTER TABLE public.reel_shares ENABLE ROW LEVEL SECURITY;
CREATE POLICY "shares read own" ON public.reel_shares FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "shares add own" ON public.reel_shares FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE INDEX reel_shares_reel_idx ON public.reel_shares (reel_id);
CREATE INDEX reel_shares_user_time_idx ON public.reel_shares (user_id, created_at DESC);
CREATE TRIGGER reel_shares_rate_limit BEFORE INSERT ON public.reel_shares
  FOR EACH ROW EXECUTE FUNCTION public.enforce_rate_limit('user_id', '30', '60');

CREATE OR REPLACE FUNCTION public.reel_engagement_counts(_reel_ids uuid[])
RETURNS TABLE (reel_id uuid, fires bigint, shares bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT r.id,
    (SELECT count(*) FROM public.reel_fires f WHERE f.reel_id = r.id),
    (SELECT count(*) FROM public.reel_shares s WHERE s.reel_id = r.id)
  FROM public.reels r
  WHERE r.id = ANY (_reel_ids[1:100]) AND r.is_published = true AND r.moderation_state <> 'removed'
$$;
REVOKE ALL ON FUNCTION public.reel_engagement_counts(uuid[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.reel_engagement_counts(uuid[]) TO anon, authenticated;

ALTER TABLE public.notifications ADD COLUMN IF NOT EXISTS actor_id uuid;

CREATE OR REPLACE FUNCTION public.notify_activity()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _actor text; _owner uuid;
BEGIN
  IF TG_TABLE_NAME = 'social_connections' THEN
    IF NEW.state <> 'active' THEN RETURN NEW; END IF;
    SELECT username INTO _actor FROM public.profiles WHERE id = NEW.follower_id;
    INSERT INTO public.notifications(user_id, actor_id, category, title, body, payload)
    VALUES (NEW.following_id, NEW.follower_id, 'viber', 'New Viber ✨', '@' || coalesce(_actor,'someone') || ' started vibing with you', jsonb_build_object('username', _actor));
  ELSIF TG_TABLE_NAME = 'chat_messages' THEN
    SELECT username INTO _actor FROM public.profiles WHERE id = NEW.sender_id;
    INSERT INTO public.notifications(user_id, actor_id, category, title, body, payload)
    SELECT p.user_id, NEW.sender_id, 'message', 'New message 💬', '@' || coalesce(_actor,'someone') || ': ' || left(coalesce(NEW.body,'sent a message'), 80), jsonb_build_object('chat_id', NEW.chat_id, 'username', _actor)
    FROM public.chat_participants p WHERE p.chat_id = NEW.chat_id AND p.user_id <> NEW.sender_id;
  ELSIF TG_TABLE_NAME = 'reel_reactions' THEN
    SELECT creator_id INTO _owner FROM public.reels WHERE id = NEW.reel_id;
    IF _owner IS NULL OR _owner = NEW.user_id THEN RETURN NEW; END IF;
    SELECT username INTO _actor FROM public.profiles WHERE id = NEW.user_id;
    INSERT INTO public.notifications(user_id, actor_id, category, title, body, payload)
    VALUES (_owner, NEW.user_id, 'reel_like', 'Reel liked ❤️', '@' || coalesce(_actor,'someone') || ' liked your Reel', jsonb_build_object('reel_id', NEW.reel_id, 'username', _actor));
  ELSIF TG_TABLE_NAME = 'reel_comments' THEN
    SELECT creator_id INTO _owner FROM public.reels WHERE id = NEW.reel_id;
    IF _owner IS NULL OR _owner = NEW.user_id THEN RETURN NEW; END IF;
    SELECT username INTO _actor FROM public.profiles WHERE id = NEW.user_id;
    INSERT INTO public.notifications(user_id, actor_id, category, title, body, payload)
    VALUES (_owner, NEW.user_id, 'reel_comment', 'New comment 💭', '@' || coalesce(_actor,'someone') || ': ' || left(NEW.body, 80), jsonb_build_object('reel_id', NEW.reel_id, 'username', _actor));
  ELSIF TG_TABLE_NAME = 'secret_messages' THEN
    INSERT INTO public.notifications(user_id, category, title, body, payload)
    VALUES (NEW.recipient_id, 'secret', 'New Secret drop 👻', 'Someone sent you an anonymous secret', '{}'::jsonb);
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.notify_activity() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER social_connections_notify AFTER INSERT ON public.social_connections FOR EACH ROW EXECUTE FUNCTION public.notify_activity();
CREATE TRIGGER chat_messages_notify AFTER INSERT ON public.chat_messages FOR EACH ROW EXECUTE FUNCTION public.notify_activity();
CREATE TRIGGER reel_reactions_notify AFTER INSERT ON public.reel_reactions FOR EACH ROW EXECUTE FUNCTION public.notify_activity();
CREATE TRIGGER reel_comments_notify AFTER INSERT ON public.reel_comments FOR EACH ROW EXECUTE FUNCTION public.notify_activity();
CREATE TRIGGER secret_messages_notify AFTER INSERT ON public.secret_messages FOR EACH ROW EXECUTE FUNCTION public.notify_activity();

CREATE OR REPLACE FUNCTION public.vibe_list(_user_id uuid, _kind text)
RETURNS TABLE(id uuid, username text, display_name text, avatar_url text, is_verified boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p.id, p.username, p.display_name, p.avatar_url, p.is_verified
  FROM public.social_connections c
  JOIN public.profiles p ON p.id = CASE WHEN _kind = 'vibers' THEN c.follower_id ELSE c.following_id END
  JOIN public.profiles owner ON owner.id = _user_id
  WHERE c.state = 'active'
    AND (CASE WHEN _kind = 'vibers' THEN c.following_id ELSE c.follower_id END) = _user_id
    AND (owner.is_private = false OR owner.id = auth.uid())
    AND NOT EXISTS (SELECT 1 FROM public.user_restrictions r WHERE r.kind = 'block' AND ((r.user_id = auth.uid() AND r.target_id = p.id) OR (r.user_id = p.id AND r.target_id = auth.uid())))
  ORDER BY c.created_at DESC
  LIMIT 500
$$;
REVOKE ALL ON FUNCTION public.vibe_list(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.vibe_list(uuid, text) TO anon, authenticated;

CREATE INDEX IF NOT EXISTS notifications_actor_idx ON public.notifications (actor_id);

REVOKE ALL ON FUNCTION public.enforce_rate_limit() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.guard_chat_block() FROM PUBLIC, anon, authenticated;

ALTER TABLE public.reels
  ADD COLUMN IF NOT EXISTS song_title TEXT,
  ADD COLUMN IF NOT EXISTS artist_name TEXT,
  ADD COLUMN IF NOT EXISTS cover_art TEXT,
  ADD COLUMN IF NOT EXISTS audio_preview_url TEXT;

CREATE INDEX IF NOT EXISTS idx_reels_song_title
  ON public.reels (lower(song_title))
  WHERE song_title IS NOT NULL;

GRANT SELECT, INSERT, DELETE ON public.social_connections TO authenticated;
GRANT ALL ON public.social_connections TO service_role;
GRANT SELECT, UPDATE, DELETE ON public.notifications TO authenticated;
GRANT ALL ON public.notifications TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.reels TO authenticated;
GRANT SELECT ON public.reels TO anon;
GRANT ALL ON public.reels TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.profiles TO authenticated;
GRANT SELECT ON public.profiles TO anon;
GRANT ALL ON public.profiles TO service_role;