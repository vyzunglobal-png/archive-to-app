CREATE OR REPLACE FUNCTION public.save_campus_pin(_emoji text, _note text, _lat double precision, _lng double precision, _hint_price_cents integer DEFAULT NULL, _hint text DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE
  _me uuid := auth.uid();
  _pin uuid;
  _text text := nullif(btrim(coalesce(_hint, '')), '');
  _price integer := CASE WHEN nullif(btrim(coalesce(_hint, '')), '') IS NULL THEN NULL ELSE _hint_price_cents END;
BEGIN
  IF _me IS NULL THEN RAISE EXCEPTION 'not_signed_in'; END IF;
  INSERT INTO public.campus_pins (user_id, emoji, note, lat, lng, hint_price_cents)
  VALUES (_me, _emoji, left(coalesce(_note, ''), 80), _lat, _lng, _price)
  ON CONFLICT (user_id) DO UPDATE SET emoji = EXCLUDED.emoji, note = EXCLUDED.note, lat = EXCLUDED.lat, lng = EXCLUDED.lng, hint_price_cents = EXCLUDED.hint_price_cents
  RETURNING id INTO _pin;
  IF _price IS NULL THEN
    DELETE FROM public.campus_pin_hints WHERE pin_id = _pin;
  ELSE
    INSERT INTO public.campus_pin_hints (pin_id, user_id, hint) VALUES (_pin, _me, left(_text, 120))
    ON CONFLICT (pin_id) DO UPDATE SET hint = EXCLUDED.hint, updated_at = now();
  END IF;
  RETURN _pin;
END $$;
REVOKE ALL ON FUNCTION public.save_campus_pin(text, text, double precision, double precision, integer, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_campus_pin(text, text, double precision, double precision, integer, text) TO authenticated;