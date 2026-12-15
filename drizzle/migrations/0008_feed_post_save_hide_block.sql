CREATE TABLE public.saved_feed_posts (
  user_id uuid NOT NULL DEFAULT auth.uid(),
  post_id uuid NOT NULL REFERENCES public.vibe_feed(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, post_id)
);
CREATE INDEX saved_feed_posts_post_idx ON public.saved_feed_posts (post_id);
GRANT SELECT, INSERT, DELETE ON public.saved_feed_posts TO authenticated;
GRANT ALL ON public.saved_feed_posts TO service_role;
ALTER TABLE public.saved_feed_posts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "saved posts own read" ON public.saved_feed_posts FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
CREATE POLICY "saved posts own insert" ON public.saved_feed_posts FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "saved posts own delete" ON public.saved_feed_posts FOR DELETE TO authenticated USING (user_id = (select auth.uid()));

CREATE TABLE public.hidden_feed_posts (
  user_id uuid NOT NULL DEFAULT auth.uid(),
  post_id uuid NOT NULL REFERENCES public.vibe_feed(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, post_id)
);
CREATE INDEX hidden_feed_posts_post_idx ON public.hidden_feed_posts (post_id);
GRANT SELECT, INSERT, DELETE ON public.hidden_feed_posts TO authenticated;
GRANT ALL ON public.hidden_feed_posts TO service_role;
ALTER TABLE public.hidden_feed_posts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "hidden posts own read" ON public.hidden_feed_posts FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
CREATE POLICY "hidden posts own insert" ON public.hidden_feed_posts FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "hidden posts own delete" ON public.hidden_feed_posts FOR DELETE TO authenticated USING (user_id = (select auth.uid()));

-- Tells the caller which of the given posts are their own (anonymous ones included); never returns anyone else's authorship.
CREATE OR REPLACE FUNCTION public.my_feed_post_ids(_post_ids uuid[]) RETURNS SETOF uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p.id FROM public.vibe_feed p WHERE p.id = ANY(_post_ids) AND p.author_id = auth.uid()
$$;
REVOKE ALL ON FUNCTION public.my_feed_post_ids(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_feed_post_ids(uuid[]) TO authenticated, service_role;

-- Signed-in readers no longer see posts from senders they blocked.
DROP POLICY IF EXISTS "vibe feed public read" ON public.vibe_feed;
CREATE POLICY "vibe feed anon read" ON public.vibe_feed FOR SELECT TO anon USING (moderation_state <> 'removed');
CREATE POLICY "vibe feed member read" ON public.vibe_feed FOR SELECT TO authenticated USING (
  moderation_state <> 'removed'
  AND NOT EXISTS (SELECT 1 FROM public.user_restrictions ur WHERE ur.user_id = (select auth.uid()) AND ur.target_id = author_id AND ur.kind = 'block')
);