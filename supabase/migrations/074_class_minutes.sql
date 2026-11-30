-- ============================================================
-- 074 — La duración de las clases pasa de horas a MINUTOS (de 30 min a 6 h, de a 30 min)
--
-- Duraciones posibles: 30 min, 1 h, 1 h y media, 2 h, 2 h y media … hasta 6 h.
-- Las franjas pueden empezar y terminar a en punto o y media, y las clases arrancan cada 30 minutos
-- dentro de la franja. El precio sigue siendo "tarifa por hora" × la duración (30 min = media tarifa,
-- redondeada al crédito); la comisión se calcula sobre ese precio.
-- Lo ya reservado no cambia: 1 h pasa a 60 min, 2 h a 120 min, etc.
-- ============================================================

-- 0. Texto de una duración: "30 min", "1 h", "1 h y media", "2 h"
CREATE OR REPLACE FUNCTION public.fmt_duration(p int)
RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN p < 60 THEN p || ' min'
              WHEN p % 60 = 0 THEN (p / 60) || ' h'
              ELSE (p / 60) || ' h y media' END;
$$;

-- 1. trainer_classes.hours -> minutes
ALTER TABLE public.trainer_classes ADD COLUMN IF NOT EXISTS minutes smallint;
UPDATE public.trainer_classes SET minutes = hours * 60 WHERE minutes IS NULL;
ALTER TABLE public.trainer_classes ALTER COLUMN minutes SET NOT NULL;
ALTER TABLE public.trainer_classes DROP CONSTRAINT IF EXISTS trainer_classes_duration;
ALTER TABLE public.trainer_classes DROP CONSTRAINT IF EXISTS trainer_classes_whole_hour;
ALTER TABLE public.trainer_classes DROP COLUMN IF EXISTS hours;
ALTER TABLE public.trainer_classes ADD CONSTRAINT trainer_classes_minutes CHECK (minutes BETWEEN 30 AND 360 AND minutes % 30 = 0);
ALTER TABLE public.trainer_classes ADD CONSTRAINT trainer_classes_duration CHECK (end_datetime = start_datetime + make_interval(mins => minutes));
ALTER TABLE public.trainer_classes ADD CONSTRAINT trainer_classes_half_hour CHECK (extract(epoch FROM start_datetime)::bigint % 1800 = 0);

-- 2. recurring_classes.hours -> minutes (y la hora de inicio puede ser en punto o y media)
ALTER TABLE public.recurring_classes ADD COLUMN IF NOT EXISTS minutes smallint;
UPDATE public.recurring_classes SET minutes = hours * 60 WHERE minutes IS NULL;
ALTER TABLE public.recurring_classes ALTER COLUMN minutes SET NOT NULL;
ALTER TABLE public.recurring_classes DROP COLUMN IF EXISTS hours;
ALTER TABLE public.recurring_classes ADD CONSTRAINT recurring_classes_minutes CHECK (minutes BETWEEN 30 AND 360 AND minutes % 30 = 0);
ALTER TABLE public.recurring_classes DROP CONSTRAINT IF EXISTS recurring_classes_start_time_check;
ALTER TABLE public.recurring_classes ADD CONSTRAINT recurring_classes_start_time_check CHECK (start_time ~ '^([01][0-9]|2[0-3]):(00|30)$');

-- 3. trainer_slots.durations (horas) -> duration_minutes
ALTER TABLE public.trainer_slots ADD COLUMN IF NOT EXISTS duration_minutes smallint[];
UPDATE public.trainer_slots SET duration_minutes = ARRAY(SELECT (d * 60)::smallint FROM unnest(durations) d ORDER BY 1)
 WHERE duration_minutes IS NULL;
ALTER TABLE public.trainer_slots ALTER COLUMN duration_minutes SET NOT NULL;
ALTER TABLE public.trainer_slots ALTER COLUMN duration_minutes SET DEFAULT '{60}';
ALTER TABLE public.trainer_slots DROP COLUMN IF EXISTS durations;
ALTER TABLE public.trainer_slots ADD CONSTRAINT trainer_slots_duration_minutes CHECK (
  cardinality(duration_minutes) BETWEEN 1 AND 12
  AND duration_minutes <@ '{30,60,90,120,150,180,210,240,270,300,330,360}'::smallint[]);

-- 4. Horarios posibles: cada 30 minutos dentro de la franja
DROP FUNCTION IF EXISTS public.class_options(uuid, date, uuid, int, uuid, int);
CREATE OR REPLACE FUNCTION public.class_options(
  p_trainer uuid, p_day date, p_sport uuid, p_minutes int, p_user uuid, p_horizon int DEFAULT 30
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
     WHERE s.trainer_id = p_trainer AND s.is_active AND p_minutes = ANY (s.duration_minutes)
       AND s.day_of_week = extract(isodow FROM d.day)::int - 1
  ),
  cand AS (
    SELECT w.*, g.st, g.st + make_interval(mins => p_minutes) AS en
      FROM win w
      CROSS JOIN sp
      CROSS JOIN LATERAL generate_series(w.w_from, w.w_to - make_interval(mins => p_minutes), interval '30 minutes') AS g(st)
     WHERE public.ar_date(g.st) = p_day
       AND g.st >= now() + interval '24 hours'
       AND public.ar_date(g.st) <= public.ar_date(now()) + p_horizon
       AND NOT EXISTS (
         SELECT 1 FROM public.trainer_blocks b
          WHERE b.trainer_id = p_trainer
            AND b.start_date <= public.ar_date(g.st + make_interval(mins => p_minutes) - interval '1 second')
            AND b.end_date   >= public.ar_date(g.st))
  ),
  ov AS (
    SELECT c.st, count(k.id) AS n_overlap,
           (max(k.id::text) FILTER (WHERE k.start_datetime = c.st AND k.sport_id = p_sport AND k.minutes = p_minutes AND k.is_group))::uuid AS match_id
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
         b.base, cm.commission, b.base + cm.commission
    FROM cand c
    JOIN ov ON ov.st = c.st
    LEFT JOIN public.trainer_classes k ON k.id = ov.match_id
    CROSS JOIN LATERAL (SELECT (CASE WHEN coalesce(k.is_group, c.cap > 1) THEN c.rate_group ELSE c.rate_individual END)::numeric AS rate) rt
    CROSS JOIN LATERAL (SELECT round(rt.rate * p_minutes / 60)::bigint AS base) b
    CROSS JOIN LATERAL (SELECT round(b.base * c.commission_percent / 100)::bigint AS commission) cm
   WHERE (ov.n_overlap = 0 OR (ov.n_overlap = 1 AND k.id IS NOT NULL))
     AND b.base IS NOT NULL
     AND (k.id IS NULL OR (SELECT count(*) FROM public.class_bookings cb WHERE cb.class_id = k.id AND cb.status <> 'CANCELLED') < k.capacity)
   ORDER BY c.st;
$$;

DROP FUNCTION IF EXISTS public.trainer_availability(uuid, text, uuid, int);
CREATE OR REPLACE FUNCTION public.trainer_availability(p_trainer uuid, p_date text, p_sport uuid, p_minutes int)
RETURNS json LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_day date;
BEGIN
  BEGIN
    v_day := p_date::date;
  EXCEPTION WHEN OTHERS THEN
    RAISE EXCEPTION 'Fecha inválida' USING ERRCODE = 'TR002';
  END;
  RETURN json_build_object(
    'date', v_day,
    'options', coalesce((
      SELECT json_agg(json_build_object(
               'start', o.start_at, 'end', o.end_at, 'minutes', p_minutes, 'location', o.location,
               'isGroup', o.is_group, 'capacity', o.capacity, 'spotsLeft', o.capacity - o.taken,
               'joinsExisting', o.class_id IS NOT NULL, 'already', o.already, 'total', o.total)
             ORDER BY o.start_at)
        FROM public.class_options(p_trainer, v_day, p_sport, p_minutes, auth.uid()) o
    ), '[]'::json)
  );
END;
$$;

DROP FUNCTION IF EXISTS public.class_take_spot(uuid, uuid, int, uuid, uuid, timestamptz, timestamptz, boolean, int, text);
CREATE OR REPLACE FUNCTION public.class_take_spot(
  p_trainer uuid, p_sport uuid, p_minutes int, p_class uuid, p_slot uuid, p_start timestamptz, p_end timestamptz,
  p_is_group boolean, p_capacity int, p_location text
)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_class uuid;
  v_cap   int;
  v_taken int;
BEGIN
  IF p_class IS NULL THEN
    INSERT INTO public.trainer_classes (trainer_id, sport_id, slot_id, start_datetime, end_datetime, minutes,
                                        is_group, capacity, location)
    VALUES (p_trainer, p_sport, p_slot, p_start, p_end, p_minutes, p_is_group, p_capacity, p_location)
    RETURNING id INTO v_class;
    RETURN v_class;
  END IF;
  SELECT capacity INTO v_cap FROM public.trainer_classes WHERE id = p_class AND status = 'OPEN' FOR UPDATE;
  SELECT count(*) INTO v_taken FROM public.class_bookings WHERE class_id = p_class AND status <> 'CANCELLED';
  IF v_cap IS NULL OR v_taken >= v_cap THEN
    RETURN NULL;
  END IF;
  RETURN p_class;
END;
$$;

-- 5. Guardar una franja (en punto o y media; duraciones en minutos)
DROP FUNCTION IF EXISTS public.trainer_save_slot(uuid, smallint, text, text, text, integer, integer, uuid[], integer[], integer);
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
  v_len    int;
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
  IF split_part(p_start, ':', 2) NOT IN ('00', '30') OR split_part(p_end, ':', 2) NOT IN ('00', '30') THEN
    RAISE EXCEPTION 'La franja tiene que empezar y terminar en punto o y media (ej. 6:00 pm o 6:30 pm)' USING ERRCODE = 'TR002';
  END IF;
  IF char_length(btrim(coalesce(p_location, ''))) NOT BETWEEN 1 AND 200 THEN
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
    INSERT INTO public.trainer_slots (trainer_id, day_of_week, start_time, end_time, location,
                                      rate_individual, rate_group, commission_percent, duration_minutes, max_students)
    VALUES (v_me, p_day, p_start, p_end, btrim(p_location), p_rate_individual, v_group, coalesce(v_pct, 10),
            v_durs, p_max_students)
    RETURNING id INTO v_id;
  ELSE
    UPDATE public.trainer_slots
       SET day_of_week = p_day, start_time = p_start, end_time = p_end, location = btrim(p_location),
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

-- 6. Lo que se muestra de las franjas y del perfil (la clave sigue siendo "durations", ahora en minutos)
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
                         'durations', s.duration_minutes, 'maxStudents', s.max_students,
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
                                 CROSS JOIN LATERAL unnest(s.duration_minutes) d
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
                 'location', s.location, 'durations', s.duration_minutes, 'maxStudents', s.max_students,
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

-- 7. Funciones largas: se ajustan sobre su texto actual. Si algo no se encuentra, la migración falla entera.
DO $$
DECLARE
  v_def text;
  v_new text;
BEGIN
  -- book_class: p_hours -> p_minutes
  v_def := pg_get_functiondef('public.book_class(uuid, uuid, uuid, timestamptz, int, bigint, uuid)'::regprocedure);
  v_new := regexp_replace(v_def, '\mp_hours\M', 'p_minutes', 'g');
  v_new := replace(v_new, 'end_datetime, hours,', 'end_datetime, minutes,');
  IF v_new = v_def OR v_new ~ 'p_hours' OR v_new ~ 'end_datetime, hours' THEN RAISE EXCEPTION 'book_class: no se pudo ajustar'; END IF;
  DROP FUNCTION public.book_class(uuid, uuid, uuid, timestamptz, int, bigint, uuid);
  EXECUTE v_new;

  -- book_class_series: p_hours -> p_minutes y la columna de la clase fija
  v_def := pg_get_functiondef('public.book_class_series(uuid, uuid, uuid, timestamptz, int, text, bigint, uuid)'::regprocedure);
  v_new := regexp_replace(v_def, '\mp_hours\M', 'p_minutes', 'g');
  v_new := replace(v_new, 'start_time, hours,', 'start_time, minutes,');
  IF v_new = v_def OR v_new ~ 'p_hours' OR v_new ~ 'start_time, hours' THEN RAISE EXCEPTION 'book_class_series: no se pudo ajustar'; END IF;
  DROP FUNCTION public.book_class_series(uuid, uuid, uuid, timestamptz, int, text, bigint, uuid);
  EXECUTE v_new;

  -- class_json: 'hours' -> 'minutes'
  v_def := pg_get_functiondef('public.class_json(uuid, text)'::regprocedure);
  v_new := replace(v_def, '''hours'', c.hours', '''minutes'', c.minutes');
  IF v_new = v_def THEN RAISE EXCEPTION 'class_json: no se pudo ajustar'; END IF;
  EXECUTE v_new;

  -- my_recurring_classes
  v_def := pg_get_functiondef('public.my_recurring_classes()'::regprocedure);
  v_new := replace(v_def, '''hours'', s.hours', '''minutes'', s.minutes');
  IF v_new = v_def THEN RAISE EXCEPTION 'my_recurring_classes: no se pudo ajustar'; END IF;
  EXECUTE v_new;

  -- Cambios de franja: la duración ahora es duration_minutes
  v_def := pg_get_functiondef('public.trainer_slot_changed()'::regprocedure);
  v_new := replace(replace(v_def, 'OLD.durations', 'OLD.duration_minutes'), 'NEW.durations', 'NEW.duration_minutes');
  IF v_new = v_def THEN RAISE EXCEPTION 'trainer_slot_changed: no se pudo ajustar'; END IF;
  EXECUTE v_new;

  -- Reprecio de fechas sin pagar: minutos, y el precio es tarifa por hora × minutos / 60
  v_def := pg_get_functiondef('public.reprice_slot_class_bookings(uuid, smallint, text)'::regprocedure);
  v_new := regexp_replace(v_def, '\mr\.hours\M', 'r.minutes', 'g');
  v_new := regexp_replace(v_new, '\mc\.hours\M', 'c.minutes', 'g');
  v_new := replace(v_new, 'make_interval(hours => r.minutes)', 'make_interval(mins => r.minutes)');
  v_new := replace(v_new, 's.durations', 's.duration_minutes');
  v_new := replace(v_new, 'v_rate * r.minutes', 'round(v_rate::numeric * r.minutes / 60)');
  IF v_new = v_def OR v_new ~ '\.hours' OR v_new ~ 'hours =>' OR v_new ~ 's\.durations' THEN
    RAISE EXCEPTION 'reprice_slot_class_bookings: no se pudo ajustar';
  END IF;
  EXECUTE v_new;
END $$;

-- 8. Permisos (las funciones recreadas vuelven a quedar solo para quien corresponde)
REVOKE ALL ON FUNCTION public.class_options(uuid, date, uuid, int, uuid, int)  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.class_take_spot(uuid, uuid, int, uuid, uuid, timestamptz, timestamptz, boolean, int, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.book_class(uuid, uuid, uuid, timestamptz, int, bigint, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.book_class_series(uuid, uuid, uuid, timestamptz, int, text, bigint, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.book_class(uuid, uuid, uuid, timestamptz, int, bigint, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.book_class_series(uuid, uuid, uuid, timestamptz, int, text, bigint, uuid) TO service_role;

REVOKE ALL ON FUNCTION public.trainer_availability(uuid, text, uuid, int) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.trainer_availability(uuid, text, uuid, int) TO anon, authenticated;
REVOKE ALL ON FUNCTION public.trainer_save_slot(uuid, smallint, text, text, text, integer, integer, uuid[], integer[], integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.trainer_save_slot(uuid, smallint, text, text, text, integer, integer, uuid[], integer[], integer) TO authenticated;
REVOKE ALL ON FUNCTION public.class_json(uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.my_recurring_classes() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_recurring_classes() TO authenticated;
REVOKE ALL ON FUNCTION public.reprice_slot_class_bookings(uuid, smallint, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.trainer_slot_changed() FROM PUBLIC, anon, authenticated;

NOTIFY pgrst, 'reload schema';
