DROP POLICY "live sponsored spots are public" ON public.sponsored_spots;
DROP POLICY "owners read their sponsored spot" ON public.sponsored_spots;
DROP POLICY "owners remove their sponsored spot" ON public.sponsored_spots;
DROP POLICY "admins manage sponsored spots" ON public.sponsored_spots;
CREATE POLICY "visitors see live sponsored spots" ON public.sponsored_spots FOR SELECT TO anon USING (status = 'active' AND active_until > now());
CREATE POLICY "members see live, own and admin spots" ON public.sponsored_spots FOR SELECT TO authenticated USING ((status = 'active' AND active_until > now()) OR owner_id = (select auth.uid()) OR (select public.has_role((select auth.uid()),'admin')));
CREATE POLICY "owners and admins remove spots" ON public.sponsored_spots FOR DELETE TO authenticated USING (owner_id = (select auth.uid()) OR (select public.has_role((select auth.uid()),'admin')));
CREATE POLICY "admins add spots" ON public.sponsored_spots FOR INSERT TO authenticated WITH CHECK ((select public.has_role((select auth.uid()),'admin')));
CREATE POLICY "admins edit spots" ON public.sponsored_spots FOR UPDATE TO authenticated USING ((select public.has_role((select auth.uid()),'admin'))) WITH CHECK ((select public.has_role((select auth.uid()),'admin')));