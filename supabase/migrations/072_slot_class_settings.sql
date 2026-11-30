-- ============================================================
-- 072 — La duración de las clases y el cupo de alumnos se definen en cada FRANJA
--
-- Antes (070): por deporte, en el perfil del entrenador.
-- Ahora: en cada franja de disponibilidad, el entrenador elige cuántas horas dura la clase
-- (una o varias opciones, ej. 1 h o 2 h) y cuántos alumnos permite (1 = individual, más = grupal).
-- Vale para todos los deportes de esa franja. La tarifa grupal se pide solo si la franja es grupal.
-- Las clases ya reservadas conservan su duración y su cupo (se copian al crearse).
-- ============================================================

-- 1. Columnas nuevas en las franjas (con lo que había en los deportes de cada una)
ALTER TABLE public.trainer_slots ADD COLUMN IF NOT EXISTS durations smallint[];
ALTER TABLE public.trainer_slots ADD COLUMN IF NOT EXISTS max_students smallint;

UPDATE public.trainer_slots s
   SET durations = coalesce((
         SELECT array_agg(DISTINCT d ORDER BY d)
           FROM public.trainer_slot_sports ss
           JOIN public.trainer_sports ts ON ts.trainer_id = s.trainer_id AND ts.sport_id = ss.sport_id
           CROSS JOIN LATERAL unnest(ts.durations) d
          WHERE ss.slot_id = s.id
            AND d <= ((public.clock_minutes(s.end_time) - public.clock_minutes(s.start_time) + 1440) % 1440) / 60), '{1}'),
       max_students = CASE WHEN s.rate_group IS NULL THEN 1 ELSE coalesce((
         SELECT max(ts.max_students)
           FROM public.trainer_slot_sports ss
           JOIN public.trainer_sports ts ON ts.trainer_id = s.trainer_id AND ts.sport_id = ss.sport_id
          WHERE ss.slot_id = s.id), 1) END
 WHERE durations IS NULL OR max_students IS NULL;

ALTER TABLE public.trainer_slots ALTER COLUMN durations SET DEFAULT '{1}';
ALTER TABLE public.trainer_slots ALTER COLUMN durations SET NOT NULL;
ALTER TABLE public.trainer_slots ALTER COLUMN max_students SET DEFAULT 1;
ALTER TABLE public.trainer_slots ALTER COLUMN max_students SET NOT NULL;
DO $$ BEGIN
  ALTER TABLE public.trainer_slots ADD CONSTRAINT trainer_slots_durations
    CHECK (cardinality(durations) BETWEEN 1 AND 8 AND durations <@ '{1,2,3,4,5,6,7,8}'::smallint[]);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE public.trainer_slots ADD CONSTRAINT trainer_slots_max_students CHECK (max_students BETWEEN 1 AND 50);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE public.trainer_slots ADD CONSTRAINT trainer_slots_group_rate
    CHECK (max_students = 1 OR rate_group IS NOT NULL);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 2. Los deportes del entrenador vuelven a ser solo una lista
DROP FUNCTION IF EXISTS public.trainer_upsert_profile(text, text, jsonb);
DROP FUNCTION IF EXISTS public.admin_set_trainer_sports(uuid, jsonb);
DROP FUNCTION IF EXISTS public.trainer_apply_sports(uuid, jsonb);

CREATE OR REPLACE FUNCTION public.trainer_apply_sports(p_trainer uuid, p_sport_ids uuid[])
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_sports uuid[] := coalesce((SELECT array_agg(DISTINCT x) FROM unnest(p_sport_ids) x), '{}');
  v_used   text;
BEGIN
  IF EXISTS (SELECT 1 FROM unnest(v_sports) x LEFT JOIN public.sports sp ON sp.id = x
              WHERE sp.id IS NULL OR NOT sp.classes_enabled OR NOT sp.is_active) THEN
    RAISE EXCEPTION 'Algún deporte elegido no admite clases' USING ERRCODE = 'TR002';
  END IF;
  -- No se puede quitar un deporte que todavía se da en una franja
  SELECT string_agg(DISTINCT sp.name, ', ') INTO v_used
    FROM public.trainer_slot_sports ss
    JOIN public.trainer_slots s ON s.id = ss.slot_id
    JOIN public.sports sp ON sp.id = ss.sport_id
   WHERE s.trainer_id = p_trainer AND NOT (ss.sport_id = ANY (v_sports));
  IF v_used IS NOT NULL THEN
    RAISE EXCEPTION 'Para quitar % primero sacalo de las franjas de disponibilidad', v_used USING ERRCODE = 'TR002';
  END IF;
  DELETE FROM public.trainer_sports WHERE trainer_id = p_trainer AND NOT (sport_id = ANY (v_sports));
  INSERT INTO public.trainer_sports (trainer_id, sport_id)
  SELECT p_trainer, x FROM unnest(v_sports) x ON CONFLICT DO NOTHING;
  -- Si quedó sin algo obligatorio y estaba publicado, vuelve a borrador
  IF cardinality(public.trainer_publish_problems(p_trainer)) > 0 THEN
    UPDATE public.trainers SET status = 'DRAFT', updated_at = now() WHERE user_id = p_trainer AND status = 'PUBLISHED';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.trainer_upsert_profile(p_bio text, p_experience text, p_sport_ids uuid[])
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_me uuid := public.require_trainer();
BEGIN
  IF char_length(coalesce(p_bio, '')) > 300 THEN
    RAISE EXCEPTION 'La descripción puede tener hasta 300 caracteres' USING ERRCODE = 'TR002';
  END IF;
  IF char_length(coalesce(p_experience, '')) > 1000 THEN
    RAISE EXCEPTION 'La experiencia puede tener hasta 1000 caracteres' USING ERRCODE = 'TR002';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('trainer-slots:' || v_me::text, 0));
  UPDATE public.trainers
     SET bio = NULLIF(btrim(p_bio), ''), experience = NULLIF(btrim(p_experience), ''), updated_at = now()
   WHERE user_id = v_me;
  PERFORM public.trainer_apply_sports(v_me, p_sport_ids);
  RETURN public.trainer_panel_json(v_me, true);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_set_trainer_sports(p_trainer uuid, p_sport_ids uuid[])
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'No autorizado' USING ERRCODE = 'TR001';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.trainers WHERE user_id = p_trainer) THEN
    RAISE EXCEPTION 'Entrenador no encontrado' USING ERRCODE = 'TR003';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('trainer-slots:' || p_trainer::text, 0));
  PERFORM public.trainer_apply_sports(p_trainer, p_sport_ids);
  RETURN public.trainer_panel_json(p_trainer, true);
END;
$$;

-- 3. Guardar una franja con su duración y su cupo
DROP FUNCTION IF EXISTS public.trainer_save_slot(uuid, smallint, text, text, text, integer, integer, uuid[]);
CREATE OR REPLACE FUNCTION public.trainer_save_slot(
  p_id uuid, p_day smallint, p_start text, p_end text, p_location text,
  p_rate_individual integer, p_rate_group integer, p_sport_ids uuid[],
  p_durations integer[], p_max_students integer
)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_me     uuid := public.require_trainer();
  v_sports uuid[] := coalesce((SELECT array_agg(DISTINCT x) FROM unnest(p_sport_ids) x), '{}');
  v_durs   smallint[] := ARRAY(SELECT DISTINCT x::smallint FROM unnest(coalesce(p_durations, '{}')) x ORDER BY 1);
  v_len_h  int;
  v_id     uuid := p_id;
  v_pct    numeric;
  v_clash  record;
  v_group  integer;
BEGIN
  IF p_day IS NULL OR p_day NOT BETWEEN 0 AND 6 THEN
    RAISE EXCEPTION 'Elegí un día de la semana' USING ERRCODE = 'TR002';
  END IF;
  IF p_start !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' OR p_end !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' OR p_start = p_end THEN
    RAISE EXCEPTION 'Revisá el horario: inicio y fin en formato HH:MM y distintos' USING ERRCODE = 'TR002';
  END IF;
  IF split_part(p_start, ':', 2) <> '00' OR split_part(p_end, ':', 2) <> '00' THEN
    RAISE EXCEPTION 'La franja tiene que empezar y terminar en hora en punto (ej. 6:00 pm)' USING ERRCODE = 'TR002';
  END IF;
  IF char_length(btrim(coalesce(p_location, ''))) NOT BETWEEN 1 AND 200 THEN
    RAISE EXCEPTION 'Indicá dónde se da la clase (hasta 200 caracteres)' USING ERRCODE = 'TR002';
  END IF;
  v_len_h := ((public.clock_minutes(p_end) - public.clock_minutes(p_start) + 1440) % 1440) / 60;
  IF cardinality(v_durs) = 0 OR NOT (v_durs <@ '{1,2,3,4,5,6,7,8}'::smallint[]) THEN
    RAISE EXCEPTION 'Elegí cuántas horas dura la clase (de 1 a 8)' USING ERRCODE = 'TR002';
  END IF;
  IF EXISTS (SELECT 1 FROM unnest(v_durs) d WHERE d > v_len_h) THEN
    RAISE EXCEPTION 'La franja dura % h: una clase no puede durar más que eso', v_len_h USING ERRCODE = 'TR002';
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
    v_group := NULL;  -- clase individual: no hay tarifa grupal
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
    INSERT INTO public.trainer_slots (trainer_id, day_of_week, start_time, end_time, location,
                                      rate_individual, rate_group, commission_percent, durations, max_students)
    VALUES (v_me, p_day, p_start, p_end, btrim(p_location), p_rate_individual, v_group, coalesce(v_pct, 10),
            v_durs, p_max_students)
    RETURNING id INTO v_id;
  ELSE
    UPDATE public.trainer_slots
       SET day_of_week = p_day, start_time = p_start, end_time = p_end, location = btrim(p_location),
           rate_individual = p_rate_individual, rate_group = v_group, durations = v_durs, max_students = p_max_students,
           is_active = true, updated_at = now()
     WHERE id = p_id;
    DELETE FROM public.trainer_slot_sports WHERE slot_id = p_id AND NOT (sport_id = ANY (v_sports));
  END IF;
  INSERT INTO public.trainer_slot_sports (slot_id, sport_id)
  SELECT v_id, x FROM unnest(v_sports) x ON CONFLICT DO NOTHING;

  RETURN public.trainer_panel_json(v_me, true);
END;
$$;

-- 4. Lo que lee la duración y el cupo, ahora de la franja
CREATE OR REPLACE FUNCTION public.trainer_publish_problems(p_trainer uuid)
RETURNS text[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT array_remove(ARRAY[
    CASE WHEN NOT EXISTS (SELECT 1 FROM public.trainer_sports WHERE trainer_id = p_trainer)
         THEN 'Elegí al menos un deporte' END,
    CASE WHEN NOT EXISTS (SELECT 1 FROM public.trainer_slots WHERE trainer_id = p_trainer AND is_active)
         THEN 'Cargá al menos una franja de disponibilidad' END,
    CASE WHEN EXISTS (
           SELECT 1 FROM public.trainer_slot_sports ss
             JOIN public.trainer_slots s ON s.id = ss.slot_id
             JOIN public.sports sp ON sp.id = ss.sport_id
            WHERE s.trainer_id = p_trainer AND s.is_active AND NOT sp.classes_enabled)
         THEN 'Hay franjas con deportes que ya no admiten clases' END
  ], NULL);
$$;

CREATE OR REPLACE FUNCTION public.trainer_panel_json(p_trainer uuid, p_with_commission boolean)
RETURNS json LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT json_build_object(
    'trainerId',  t.user_id,
    'firstName',  p.first_name, 'lastName', p.last_name, 'email', p.email, 'phone', p.phone,
    'dni',        p.dni, 'avatarUrl', p.avatar_url, 'isActive', p.is_active, 'role', p.role,
    'status',     t.status, 'bio', t.bio, 'experience', t.experience,
    'publishedAt', t.published_at, 'suspendedAt', t.suspended_at, 'suspendedReason', t.suspended_reason,
    'createdAt',  t.created_at,
    'sports', coalesce((SELECT json_agg(json_build_object('id', sp.id, 'name', sp.name,
                         'classesEnabled', sp.classes_enabled) ORDER BY sp.name)
                          FROM public.trainer_sports ts JOIN public.sports sp ON sp.id = ts.sport_id
                         WHERE ts.trainer_id = t.user_id), '[]'::json),
    'slots', coalesce((SELECT json_agg(json_build_object(
                         'id', s.id, 'dayOfWeek', s.day_of_week, 'startTime', s.start_time, 'endTime', s.end_time,
                         'location', s.location, 'rateIndividual', s.rate_individual, 'rateGroup', s.rate_group,
                         'durations', s.durations, 'maxStudents', s.max_students,
                         'commissionPercent', s.commission_percent,
                         'finalIndividual', s.rate_individual + round(s.rate_individual * s.commission_percent / 100),
                         'finalGroup', CASE WHEN s.rate_group IS NOT NULL
                                            THEN s.rate_group + round(s.rate_group * s.commission_percent / 100) END,
                         'isActive', s.is_active,
                         'sports', coalesce((SELECT json_agg(json_build_object('id', sp.id, 'name', sp.name) ORDER BY sp.name)
                                               FROM public.trainer_slot_sports ss JOIN public.sports sp ON sp.id = ss.sport_id
                                              WHERE ss.slot_id = s.id), '[]'::json))
                       ORDER BY s.day_of_week, s.start_time)
                         FROM public.trainer_slots s WHERE s.trainer_id = t.user_id), '[]'::json),
    'blocks', coalesce((SELECT json_agg(json_build_object('id', b.id, 'startDate', b.start_date, 'endDate', b.end_date,
                          'reason', b.reason) ORDER BY b.start_date)
                          FROM public.trainer_blocks b
                         WHERE b.trainer_id = t.user_id
                           AND b.end_date >= (now() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date), '[]'::json),
    'publishProblems', to_json(public.trainer_publish_problems(t.user_id)),
    'withCommission', p_with_commission
  )
  FROM public.trainers t JOIN public.profiles p ON p.id = t.user_id
  WHERE t.user_id = p_trainer;
$$;

-- Perfil público: de cada deporte, las duraciones que ofrece (todas las de sus franjas) y el cupo más alto
CREATE OR REPLACE FUNCTION public.trainer_public_profile(p_trainer uuid)
RETURNS json LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.trainer_is_public(p_trainer) THEN
    RAISE EXCEPTION 'Este entrenador no está disponible' USING ERRCODE = 'TR003';
  END IF;
  RETURN (
    SELECT json_build_object(
      'trainerId', t.user_id, 'firstName', p.first_name, 'lastName', p.last_name, 'avatarUrl', p.avatar_url,
      'bio', t.bio, 'experience', t.experience, 'isMe', t.user_id = auth.uid(),
      'sports', coalesce((
        SELECT json_agg(json_build_object(
                 'id', sp.id, 'name', sp.name,
                 'durations', (SELECT json_agg(DISTINCT d ORDER BY d)
                                 FROM public.trainer_slots s
                                 JOIN public.trainer_slot_sports ss ON ss.slot_id = s.id AND ss.sport_id = sp.id
                                 CROSS JOIN LATERAL unnest(s.durations) d
                                WHERE s.trainer_id = t.user_id AND s.is_active),
                 'maxStudents', (SELECT max(s.max_students)
                                   FROM public.trainer_slots s
                                   JOIN public.trainer_slot_sports ss ON ss.slot_id = s.id AND ss.sport_id = sp.id
                                  WHERE s.trainer_id = t.user_id AND s.is_active)) ORDER BY sp.name)
          FROM public.trainer_sports ts JOIN public.sports sp ON sp.id = ts.sport_id
         WHERE ts.trainer_id = t.user_id AND sp.is_active AND sp.classes_enabled
           AND EXISTS (SELECT 1 FROM public.trainer_slots s JOIN public.trainer_slot_sports ss ON ss.slot_id = s.id
                        WHERE s.trainer_id = t.user_id AND s.is_active AND ss.sport_id = sp.id)), '[]'::json),
      'slots', coalesce((
        SELECT json_agg(json_build_object(
                 'id', s.id, 'dayOfWeek', s.day_of_week, 'startTime', s.start_time, 'endTime', s.end_time,
                 'location', s.location, 'durations', s.durations, 'maxStudents', s.max_students,
                 'finalIndividual', public.trainer_final_rate(s.rate_individual, s.commission_percent),
                 'finalGroup', public.trainer_final_rate(s.rate_group, s.commission_percent),
                 'sports', coalesce((SELECT json_agg(json_build_object('id', sp.id, 'name', sp.name) ORDER BY sp.name)
                                       FROM public.trainer_slot_sports ss JOIN public.sports sp ON sp.id = ss.sport_id
                                      WHERE ss.slot_id = s.id AND sp.is_active AND sp.classes_enabled), '[]'::json))
               ORDER BY s.day_of_week, s.start_time)
          FROM public.trainer_slots s WHERE s.trainer_id = t.user_id AND s.is_active), '[]'::json)
    )
      FROM public.trainers t JOIN public.profiles p ON p.id = t.user_id
     WHERE t.user_id = p_trainer
  );
END;
$$;

-- Horarios posibles: la duración permitida y el cupo salen de la franja donde cae la clase
CREATE OR REPLACE FUNCTION public.class_options(
  p_trainer uuid, p_day date, p_sport uuid, p_hours int, p_user uuid, p_horizon int DEFAULT 30
)
RETURNS TABLE (
  start_at timestamptz, end_at timestamptz, slot_id uuid, location text, is_group boolean, capacity int,
  class_id uuid, taken int, already boolean, base bigint, commission bigint, total bigint
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH sp AS (
    SELECT s.id
      FROM public.sports s
      JOIN public.trainer_sports ts ON ts.sport_id = s.id AND ts.trainer_id = p_trainer
     WHERE s.id = p_sport AND s.is_active AND s.classes_enabled AND public.trainer_is_public(p_trainer)
  ),
  win AS (
    SELECT s.id AS slot_id, s.location, s.rate_individual, s.rate_group, s.commission_percent, s.max_students AS cap,
           ((d.day::timestamp + s.start_time::time) AT TIME ZONE 'America/Argentina/Buenos_Aires') AS w_from,
           ((d.day::timestamp + s.start_time::time) AT TIME ZONE 'America/Argentina/Buenos_Aires')
             + make_interval(mins => ((public.clock_minutes(s.end_time) - public.clock_minutes(s.start_time) + 1440) % 1440)) AS w_to
      FROM public.trainer_slots s
      JOIN public.trainer_slot_sports ss ON ss.slot_id = s.id AND ss.sport_id = p_sport
      CROSS JOIN (VALUES (p_day - 1), (p_day)) AS d(day)
     WHERE s.trainer_id = p_trainer AND s.is_active AND p_hours = ANY (s.durations)
       AND s.day_of_week = extract(isodow FROM d.day)::int - 1
  ),
  cand AS (
    SELECT w.*, g.st, g.st + make_interval(hours => p_hours) AS en
      FROM win w
      CROSS JOIN sp
      CROSS JOIN LATERAL generate_series(w.w_from, w.w_to - make_interval(hours => p_hours), interval '1 hour') AS g(st)
     WHERE public.ar_date(g.st) = p_day
       AND g.st >= now() + interval '24 hours'
       AND public.ar_date(g.st) <= public.ar_date(now()) + p_horizon
       AND NOT EXISTS (
         SELECT 1 FROM public.trainer_blocks b
          WHERE b.trainer_id = p_trainer
            AND b.start_date <= public.ar_date(g.st + make_interval(hours => p_hours) - interval '1 second')
            AND b.end_date   >= public.ar_date(g.st))
  ),
  ov AS (
    SELECT c.st, count(k.id) AS n_overlap,
           (max(k.id::text) FILTER (WHERE k.start_datetime = c.st AND k.sport_id = p_sport AND k.hours = p_hours AND k.is_group))::uuid AS match_id
      FROM cand c
      LEFT JOIN public.trainer_classes k
        ON k.trainer_id = p_trainer AND k.status <> 'CANCELLED'
       AND k.start_datetime < c.en AND k.end_datetime > c.st
     GROUP BY c.st
  )
  SELECT c.st, c.en, c.slot_id, c.location,
         coalesce(k.is_group, c.cap > 1), coalesce(k.capacity, c.cap)::int,
         k.id,
         coalesce((SELECT count(*) FROM public.class_bookings cb WHERE cb.class_id = k.id AND cb.status <> 'CANCELLED'), 0)::int,
         coalesce(EXISTS (SELECT 1 FROM public.class_bookings cb WHERE cb.class_id = k.id AND cb.user_id = p_user AND cb.status <> 'CANCELLED'), false),
         pr.base, pr.commission, pr.base + pr.commission
    FROM cand c
    JOIN ov ON ov.st = c.st
    LEFT JOIN public.trainer_classes k ON k.id = ov.match_id
    CROSS JOIN LATERAL (
      SELECT (CASE WHEN coalesce(k.is_group, c.cap > 1) THEN c.rate_group ELSE c.rate_individual END)::bigint * p_hours AS base,
             round((CASE WHEN coalesce(k.is_group, c.cap > 1) THEN c.rate_group ELSE c.rate_individual END)::numeric
                   * p_hours * c.commission_percent / 100)::bigint AS commission
    ) pr
   WHERE (ov.n_overlap = 0 OR (ov.n_overlap = 1 AND k.id IS NOT NULL))
     AND pr.base IS NOT NULL
     AND (k.id IS NULL OR (SELECT count(*) FROM public.class_bookings cb WHERE cb.class_id = k.id AND cb.status <> 'CANCELLED') < k.capacity)
   ORDER BY c.st;
$$;
REVOKE ALL ON FUNCTION public.class_options(uuid, date, uuid, int, uuid, int) FROM PUBLIC, anon, authenticated;

-- 5. Ajustes en funciones largas (070 / 067). Si el texto esperado no está, la migración falla entera.
DO $$
DECLARE
  v_def text;
  v_new text;
BEGIN
  -- Búsqueda: el precio grupal cuenta si la franja es grupal
  v_def := pg_get_functiondef('public.search_trainers(uuid, int, bigint, bigint, int, int)'::regprocedure);
  v_new := regexp_replace(v_def,
    'AND EXISTS \(SELECT 1 FROM public\.trainer_slot_sports ss\s+JOIN public\.trainer_sports tsg.*?tsg\.max_students > 1\)',
    'AND s.max_students > 1');
  IF v_new = v_def THEN RAISE EXCEPTION 'search_trainers: no se encontró el texto a reemplazar'; END IF;
  EXECUTE v_new;

  -- Cambios de franja: también cuando cambian la duración o el cupo
  v_def := pg_get_functiondef('public.trainer_slot_changed()'::regprocedure);
  v_new := regexp_replace(v_def, 'OLD\.commission_percent,\s*OLD\.is_active\)', 'OLD.commission_percent, OLD.is_active, OLD.durations, OLD.max_students)');
  v_new := regexp_replace(v_new, 'NEW\.commission_percent,\s*NEW\.is_active\)', 'NEW.commission_percent, NEW.is_active, NEW.durations, NEW.max_students)');
  IF v_new = v_def THEN RAISE EXCEPTION 'trainer_slot_changed: no se encontró el texto a reemplazar'; END IF;
  EXECUTE v_new;

  -- Reprecio: una fecha sin pagar cuya duración la franja ya no ofrece se cancela sola
  v_def := pg_get_functiondef('public.reprice_slot_class_bookings(uuid, smallint, text)'::regprocedure);
  v_new := replace(v_def, 'v_ok := s.is_active', 'v_ok := s.is_active AND r.hours = ANY (s.durations)');
  IF v_new = v_def THEN RAISE EXCEPTION 'reprice_slot_class_bookings: no se encontró el texto a reemplazar'; END IF;
  EXECUTE v_new;
END $$;

-- 6. Se van las columnas de 070 (la configuración ya no es por deporte)
ALTER TABLE public.trainer_sports DROP COLUMN IF EXISTS durations;
ALTER TABLE public.trainer_sports DROP COLUMN IF EXISTS max_students;

-- 7. Permisos
REVOKE ALL ON FUNCTION public.trainer_apply_sports(uuid, uuid[])  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.trainer_upsert_profile(text, text, uuid[]) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_set_trainer_sports(uuid, uuid[])     FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.trainer_save_slot(uuid, smallint, text, text, text, integer, integer, uuid[], integer[], integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.trainer_upsert_profile(text, text, uuid[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_trainer_sports(uuid, uuid[])     TO authenticated;
GRANT EXECUTE ON FUNCTION public.trainer_save_slot(uuid, smallint, text, text, text, integer, integer, uuid[], integer[], integer) TO authenticated;

NOTIFY pgrst, 'reload schema';
