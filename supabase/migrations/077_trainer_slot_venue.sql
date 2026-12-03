-- ============================================================
-- 077 · Franja del entrenador vinculada a un complejo
--
-- La franja puede estar en un complejo registrado (venue_id) o en otro lugar escrito a mano.
-- Con complejo, el texto del lugar (trainer_slots.location) lo arma la base con el nombre, la
-- dirección y el municipio del complejo, y se actualiza solo si el complejo cambia. Ese cambio
-- pasa por el trigger de siempre (067, E23): las fechas sin pagar de clases fijas toman el lugar nuevo.
-- Si el complejo se borra, la franja queda con el último texto (venue_id en NULL).
-- ============================================================

-- 1. Columna
ALTER TABLE public.trainer_slots
  ADD COLUMN IF NOT EXISTS venue_id uuid REFERENCES public.venues(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_trainer_slots_venue ON public.trainer_slots(venue_id) WHERE venue_id IS NOT NULL;

-- 2. Texto del lugar de un complejo: "Nombre — dirección, municipio" (máx. 200, como el CHECK de location)
CREATE OR REPLACE FUNCTION public.venue_place_label(p_name text, p_address text, p_city text)
RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT left(
    CASE WHEN concat_ws(', ', nullif(btrim(p_address), ''), nullif(btrim(p_city), '')) = ''
         THEN btrim(p_name)
         ELSE btrim(p_name) || ' — ' || concat_ws(', ', nullif(btrim(p_address), ''), nullif(btrim(p_city), '')) END,
    200);
$$;

-- 3. Con complejo, el lugar siempre sale del complejo (nadie lo escribe a mano)
CREATE OR REPLACE FUNCTION public.trainer_slot_fill_venue()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v record;
BEGIN
  IF NEW.venue_id IS NULL THEN
    RETURN NEW;
  END IF;
  SELECT name, address, city, is_active INTO v FROM public.venues WHERE id = NEW.venue_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Ese complejo no existe' USING ERRCODE = 'TR002';
  END IF;
  -- Elegir un complejo nuevo exige que esté activo (uno ya elegido se conserva aunque se desactive)
  IF NOT v.is_active AND (TG_OP = 'INSERT' OR NEW.venue_id IS DISTINCT FROM OLD.venue_id) THEN
    RAISE EXCEPTION 'Ese complejo no está disponible' USING ERRCODE = 'TR002';
  END IF;
  NEW.location := public.venue_place_label(v.name, v.address, v.city);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trainer_slot_fill_venue ON public.trainer_slots;
CREATE TRIGGER trainer_slot_fill_venue BEFORE INSERT OR UPDATE ON public.trainer_slots
  FOR EACH ROW EXECUTE FUNCTION public.trainer_slot_fill_venue();

-- 4. Si el complejo cambia de nombre, dirección o municipio, sus franjas toman el texto nuevo
CREATE OR REPLACE FUNCTION public.venue_place_changed()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_label text := public.venue_place_label(NEW.name, NEW.address, NEW.city);
BEGIN
  UPDATE public.trainer_slots
     SET location = v_label
   WHERE venue_id = NEW.id AND location IS DISTINCT FROM v_label;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS venue_place_changed ON public.venues;
CREATE TRIGGER venue_place_changed AFTER UPDATE OF name, address, city ON public.venues
  FOR EACH ROW EXECUTE FUNCTION public.venue_place_changed();

-- 5. Vincular las franjas que ya tenían exactamente el texto de un complejo (las cargadas con el selector)
UPDATE public.trainer_slots s
   SET venue_id = v.id
  FROM public.venues v
 WHERE s.venue_id IS NULL
   AND s.location = public.venue_place_label(v.name, v.address, v.city);

-- 6. Guardar una franja: mismo cuerpo que la 074 + p_venue_id (con complejo, el lugar sale de él)
DROP FUNCTION IF EXISTS public.trainer_save_slot(uuid, smallint, text, text, text, integer, integer, uuid[], integer[], integer);
CREATE OR REPLACE FUNCTION public.trainer_save_slot(
  p_id uuid, p_day smallint, p_start text, p_end text, p_location text,
  p_rate_individual integer, p_rate_group integer, p_sport_ids uuid[],
  p_durations integer[], p_max_students integer, p_venue_id uuid DEFAULT NULL
)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_me     uuid := public.require_trainer();
  v_sports uuid[] := coalesce((SELECT array_agg(DISTINCT x) FROM unnest(p_sport_ids) x), '{}');
  v_durs   smallint[] := ARRAY(SELECT DISTINCT x::smallint FROM unnest(coalesce(p_durations, '{}')) x ORDER BY 1);
  v_len    int;
  v_id     uuid := p_id;
  v_pct    numeric;
  v_clash  record;
  v_group  integer;
  v_loc    text := btrim(coalesce(p_location, ''));
BEGIN
  IF p_day IS NULL OR p_day NOT BETWEEN 0 AND 6 THEN
    RAISE EXCEPTION 'Elegí un día de la semana' USING ERRCODE = 'TR002';
  END IF;
  IF p_start !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' OR p_end !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' OR p_start = p_end THEN
    RAISE EXCEPTION 'Revisá el horario: inicio y fin en formato HH:MM y distintos' USING ERRCODE = 'TR002';
  END IF;
  IF split_part(p_start, ':', 2) NOT IN ('00', '30') OR split_part(p_end, ':', 2) NOT IN ('00', '30') THEN
    RAISE EXCEPTION 'La franja tiene que empezar y terminar en punto o y media (ej. 6:00 pm o 6:30 pm)' USING ERRCODE = 'TR002';
  END IF;
  IF p_venue_id IS NOT NULL THEN
    -- El texto lo completa el trigger con los datos del complejo
    SELECT public.venue_place_label(name, address, city) INTO v_loc FROM public.venues WHERE id = p_venue_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Ese complejo no existe' USING ERRCODE = 'TR002';
    END IF;
  ELSIF char_length(v_loc) NOT BETWEEN 1 AND 200 THEN
    RAISE EXCEPTION 'Indicá dónde se da la clase (hasta 200 caracteres)' USING ERRCODE = 'TR002';
  END IF;
  v_len := (public.clock_minutes(p_end) - public.clock_minutes(p_start) + 1440) % 1440;
  IF cardinality(v_durs) = 0 OR NOT (v_durs <@ '{30,60,90,120,150,180,210,240,270,300,330,360}'::smallint[]) THEN
    RAISE EXCEPTION 'Elegí cuánto dura la clase (de 30 minutos a 6 horas, de a media hora)' USING ERRCODE = 'TR002';
  END IF;
  IF EXISTS (SELECT 1 FROM unnest(v_durs) d WHERE d > v_len) THEN
    RAISE EXCEPTION 'La franja dura %: una clase no puede durar más que eso', public.fmt_duration(v_len) USING ERRCODE = 'TR002';
  END IF;
  IF p_max_students IS NULL OR p_max_students NOT BETWEEN 1 AND 50 THEN
    RAISE EXCEPTION 'El cupo tiene que ser entre 1 y 50 alumnos' USING ERRCODE = 'TR002';
  END IF;
  IF p_rate_individual IS NULL OR p_rate_individual NOT BETWEEN 1 AND 10000000 THEN
    RAISE EXCEPTION 'La tarifa individual tiene que ser mayor que 0' USING ERRCODE = 'TR002';
  END IF;
  IF p_max_students > 1 THEN
    IF p_rate_group IS NULL OR p_rate_group NOT BETWEEN 1 AND 10000000 THEN
      RAISE EXCEPTION 'Cargá la tarifa grupal: la franja es para varios alumnos' USING ERRCODE = 'TR002';
    END IF;
    v_group := p_rate_group;
  ELSE
    v_group := NULL;
  END IF;
  IF cardinality(v_sports) = 0 THEN
    RAISE EXCEPTION 'Elegí al menos un deporte para la franja' USING ERRCODE = 'TR002';
  END IF;
  IF EXISTS (SELECT 1 FROM unnest(v_sports) x
              WHERE NOT EXISTS (SELECT 1 FROM public.trainer_sports ts WHERE ts.trainer_id = v_me AND ts.sport_id = x)) THEN
    RAISE EXCEPTION 'La franja solo puede tener deportes de tu perfil' USING ERRCODE = 'TR002';
  END IF;
  IF p_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.trainer_slots WHERE id = p_id AND trainer_id = v_me) THEN
    RAISE EXCEPTION 'Franja no encontrada' USING ERRCODE = 'TR003';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('trainer-slots:' || v_me::text, 0));
  SELECT s.day_of_week, s.start_time, s.end_time INTO v_clash
    FROM public.trainer_slots s
   WHERE s.trainer_id = v_me AND s.is_active AND s.id IS DISTINCT FROM p_id
     AND public.trainer_slots_overlap(s.day_of_week, s.start_time, s.end_time, p_day, p_start, p_end)
   LIMIT 1;
  IF FOUND THEN
    RAISE EXCEPTION 'Se pisa con otra franja tuya (% a %)',
      to_char(v_clash.start_time::time, 'FMHH12:MI am'), to_char(v_clash.end_time::time, 'FMHH12:MI am') USING ERRCODE = 'TR002';
  END IF;

  IF p_id IS NULL THEN
    SELECT commission_percent INTO v_pct FROM public.trainer_slots
     WHERE trainer_id = v_me ORDER BY updated_at DESC LIMIT 1;
    INSERT INTO public.trainer_slots (trainer_id, day_of_week, start_time, end_time, location, venue_id,
                                      rate_individual, rate_group, commission_percent, duration_minutes, max_students)
    VALUES (v_me, p_day, p_start, p_end, v_loc, p_venue_id, p_rate_individual, v_group, coalesce(v_pct, 10),
            v_durs, p_max_students)
    RETURNING id INTO v_id;
  ELSE
    UPDATE public.trainer_slots
       SET day_of_week = p_day, start_time = p_start, end_time = p_end, location = v_loc, venue_id = p_venue_id,
           rate_individual = p_rate_individual, rate_group = v_group, duration_minutes = v_durs, max_students = p_max_students,
           is_active = true, updated_at = now()
     WHERE id = p_id;
    DELETE FROM public.trainer_slot_sports WHERE slot_id = p_id AND NOT (sport_id = ANY (v_sports));
  END IF;
  INSERT INTO public.trainer_slot_sports (slot_id, sport_id)
  SELECT v_id, x FROM unnest(v_sports) x ON CONFLICT DO NOTHING;

  RETURN public.trainer_panel_json(v_me, true);
END;
$$;

-- 7. Las franjas devuelven venueId (panel del entrenador y perfil público). Se ajusta el texto actual.
DO $$
DECLARE
  v_fn  text;
  v_def text;
  v_new text;
BEGIN
  FOREACH v_fn IN ARRAY ARRAY['public.trainer_panel_json(uuid, boolean)', 'public.trainer_public_profile(uuid)'] LOOP
    v_def := pg_get_functiondef(v_fn::regprocedure);
    v_new := replace(v_def, '''location'', s.location,', '''location'', s.location, ''venueId'', s.venue_id,');
    IF v_new = v_def THEN
      RAISE EXCEPTION '077: no se encontró ''location'' en %', v_fn;
    END IF;
    EXECUTE v_new;
  END LOOP;
END;
$$;

-- 8. Permisos
REVOKE ALL ON FUNCTION public.trainer_slot_fill_venue() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.venue_place_changed()     FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.trainer_save_slot(uuid, smallint, text, text, text, integer, integer, uuid[], integer[], integer, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.trainer_save_slot(uuid, smallint, text, text, text, integer, integer, uuid[], integer[], integer, uuid) TO authenticated;

NOTIFY pgrst, 'reload schema';
