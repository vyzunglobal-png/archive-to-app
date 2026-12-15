CREATE TABLE public.post_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES public.vibe_feed(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  body text NOT NULL CHECK (length(body) BETWEEN 1 AND 300),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX post_comments_post_idx ON public.post_comments (post_id, created_at);
GRANT SELECT ON public.post_comments TO anon;
GRANT SELECT, INSERT, DELETE ON public.post_comments TO authenticated;
GRANT ALL ON public.post_comments TO service_role;
ALTER TABLE public.post_comments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "post comments read" ON public.post_comments FOR SELECT USING (EXISTS (SELECT 1 FROM public.vibe_feed p WHERE p.id = post_id AND p.moderation_state <> 'removed'));
CREATE POLICY "post comments insert own" ON public.post_comments FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()) AND EXISTS (SELECT 1 FROM public.vibe_feed p WHERE p.id = post_id AND p.moderation_state <> 'removed'));
CREATE POLICY "post comments delete own" ON public.post_comments FOR DELETE TO authenticated USING (user_id = (select auth.uid()));
CREATE TRIGGER post_comments_blocked_words BEFORE INSERT ON public.post_comments FOR EACH ROW EXECUTE FUNCTION public.guard_blocked_words('body');
CREATE TRIGGER post_comments_rate_limit BEFORE INSERT ON public.post_comments FOR EACH ROW EXECUTE FUNCTION public.enforce_rate_limit('user_id', '10', '60');