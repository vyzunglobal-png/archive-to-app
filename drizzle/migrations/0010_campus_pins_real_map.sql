ALTER TABLE public.campus_pins
  ADD COLUMN lat double precision CHECK (lat BETWEEN -85 AND 85),
  ADD COLUMN lng double precision CHECK (lng BETWEEN -180 AND 180),
  ADD COLUMN hint_price_cents integer CHECK (hint_price_cents IN (10, 25, 50, 99)),
  ADD COLUMN glow boolean NOT NULL DEFAULT false;
ALTER TABLE public.campus_pins ALTER COLUMN x SET DEFAULT 50;
ALTER TABLE public.campus_pins ALTER COLUMN y SET DEFAULT 50;
COMMENT ON COLUMN public.campus_pins.x IS 'DEPRECATED: replaced by lng';
COMMENT ON COLUMN public.campus_pins.y IS 'DEPRECATED: replaced by lat';

-- glow is a paid boost: only server-side code (no end-user session) may change it.
CREATE OR REPLACE FUNCTION public.campus_pin_window()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  NEW.created_at := now();
  NEW.expires_at := now() + interval '24 hours';
  IF auth.uid() IS NOT NULL THEN
    IF TG_OP = 'INSERT' THEN NEW.glow := false; ELSE NEW.glow := OLD.glow; END IF;
  END IF;
  RETURN NEW;
END $$;

CREATE TABLE public.campus_pin_hints (
  pin_id uuid PRIMARY KEY REFERENCES public.campus_pins(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  hint text NOT NULL CHECK (char_length(hint) BETWEEN 1 AND 120),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX campus_pin_hints_user_idx ON public.campus_pin_hints (user_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.campus_pin_hints TO authenticated;
GRANT ALL ON public.campus_pin_hints TO service_role;
ALTER TABLE public.campus_pin_hints ENABLE ROW LEVEL SECURITY;
CREATE POLICY "pin hints owner read" ON public.campus_pin_hints FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
CREATE POLICY "pin hints owner insert" ON public.campus_pin_hints FOR INSERT TO authenticated
  WITH CHECK (user_id = (select auth.uid()) AND EXISTS (SELECT 1 FROM public.campus_pins p WHERE p.id = pin_id AND p.user_id = (select auth.uid())));
CREATE POLICY "pin hints owner update" ON public.campus_pin_hints FOR UPDATE TO authenticated
  USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "pin hints owner delete" ON public.campus_pin_hints FOR DELETE TO authenticated USING (user_id = (select auth.uid()));