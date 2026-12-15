REVOKE INSERT ON public.chats, public.chat_participants FROM authenticated;
CREATE OR REPLACE FUNCTION public.feed_reaction_counts(_post_ids uuid[]) RETURNS TABLE(post_id uuid, reaction public.reaction_key, total bigint) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$ SELECT f.post_id, f.reaction, count(*)::bigint FROM public.feed_reactions f JOIN public.vibe_feed p ON p.id = f.post_id WHERE f.post_id = ANY(_post_ids[1:10]) AND (p.moderation_state <> 'removed' OR p.author_id = (select auth.uid())) GROUP BY f.post_id, f.reaction $$;
REVOKE ALL ON FUNCTION public.feed_reaction_counts(uuid[]) FROM public;
GRANT EXECUTE ON FUNCTION public.feed_reaction_counts(uuid[]) TO anon, authenticated, service_role;
