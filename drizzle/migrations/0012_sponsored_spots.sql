CREATE TABLE public.sponsored_spots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL UNIQUE,
  name text NOT NULL CHECK (char_length(name) BETWEEN 2 AND 60),
  offer text NOT NULL DEFAULT '' CHECK (char_length(offer) <= 120),
  place_label text NOT NULL DEFAULT '' CHECK (char_length(place_label) <= 160),
  lat double precision NOT NULL CHECK (lat BETWEEN -85 AND 85),
  lng double precision NOT NULL CHECK (lng BETWEEN -180 AND 180),
  status text NOT NULL DEFAULT 'preview' CHECK (status IN ('preview','active')),
  active_until timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX sponsored_spots_live_idx ON public.sponsored_spots (status, active_until);
GRANT SELECT ON public.sponsored_spots TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.sponsored_spots TO authenticated;
GRANT ALL ON public.sponsored_spots TO service_role;
ALTER TABLE public.sponsored_spots ENABLE ROW LEVEL SECURITY;
CREATE POLICY "live sponsored spots are public" ON public.sponsored_spots FOR SELECT TO anon, authenticated USING (status = 'active' AND active_until > now());
CREATE POLICY "owners read their sponsored spot" ON public.sponsored_spots FOR SELECT TO authenticated USING (owner_id = (select auth.uid()));
CREATE POLICY "owners remove their sponsored spot" ON public.sponsored_spots FOR DELETE TO authenticated USING (owner_id = (select auth.uid()));
CREATE POLICY "admins manage sponsored spots" ON public.sponsored_spots FOR ALL TO authenticated USING (public.has_role((select auth.uid()),'admin')) WITH CHECK (public.has_role((select auth.uid()),'admin'));

CREATE FUNCTION public.save_sponsored_spot(_name text, _offer text, _place_label text, _lat double precision, _lng double precision)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _me uuid := auth.uid(); _id uuid;
BEGIN
  IF _me IS NULL THEN RAISE EXCEPTION 'not_signed_in'; END IF;
  INSERT INTO public.sponsored_spots (owner_id, name, offer, place_label, lat, lng)
  VALUES (_me, btrim(_name), btrim(coalesce(_offer,'')), btrim(coalesce(_place_label,'')), _lat, _lng)
  ON CONFLICT (owner_id) DO UPDATE SET name = excluded.name, offer = excluded.offer, place_label = excluded.place_label, lat = excluded.lat, lng = excluded.lng, updated_at = now()
  RETURNING id INTO _id;
  RETURN _id;
END $$;
REVOKE ALL ON FUNCTION public.save_sponsored_spot(text,text,text,double precision,double precision) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_sponsored_spot(text,text,text,double precision,double precision) TO authenticated;