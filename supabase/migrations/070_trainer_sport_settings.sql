-- ============================================================
-- 070 — Entrenadores: la duración y el cupo de las clases los define cada entrenador
--
-- Antes (065): el admin general fijaba por DEPORTE las duraciones (class_durations) y el cupo
-- (class_max_students), iguales para todos los entrenadores.
-- Ahora: cada entrenador elige, por cada deporte que enseña, las duraciones que ofrece (1 a 8 h)
-- y el cupo de alumnos (1 = individual; más de 1 = grupal). El admin general también puede
-- cambiarlos desde el detalle del entrenador. En Deportes el admin solo decide si admite clases.
-- Las clases ya reservadas no cambian (copian duración y cupo al crearse).
-- ============================================================

-- 1. Configuración por entrenador y deporte (se copia la que había en el deporte)
ALTER TABLE public.trainer_sports ADD COLUMN IF NOT EXISTS durations smallint[];
ALTER TABLE public.trainer_sports ADD COLUMN IF NOT EXISTS max_students smallint;
UPDATE public.trainer_sports ts
   SET durations = coalesce(ts.durations, sp.class_durations, '{1}'),
       max_students = coalesce(ts.max_students, sp.class_max_students, 1)
  FROM public.sports sp
 WHERE sp.id = ts.sport_id;
ALTER TABLE public.trainer_sports ALTER COLUMN durations SET DEFAULT '{1}';
ALTER TABLE public.trainer_sports ALTER COLUMN durations SET NOT NULL;
ALTER TABLE public.trainer_sports ALTER COLUMN max_students SET DEFAULT 1;
ALTER TABLE public.trainer_sports ALTER COLUMN max_students SET NOT NULL;
DO $$ BEGIN
  ALTER TABLE public.trainer_sports ADD CONSTRAINT trainer_sports_durations
    CHECK (cardinality(durations) BETWEEN 1 AND 8 AND durations <@ '{1,2,3,4,5,6,7,8}'::smallint[]);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE public.trainer_sports ADD CONSTRAINT trainer_sports_max_students CHECK (max_students BETWEEN 1 AND 50);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 2. Guardar los deportes de un entrenador con su configuración. Uso interno (entrenador y admin).
--    p_sports: [{ "sportId": uuid, "durations": [1,2], "maxStudents": 4 }, ...]
CREATE OR REPLACE FUNCTION public.trainer_apply_sports(p_trainer uuid, p_sports jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  r      record;
  v_ids  uuid[] := '{}';
  v_used text;
  v_bad  text;
BEGIN
  IF p_sports IS NULL OR jsonb_typeof(p_sports) <> 'array' THEN
    RAISE EXCEPTION 'Deportes inválidos' USING ERRCODE = 'TR002';
  END IF;

  FOR r IN
    SELECT (e ->> 'sportId')::uuid AS sport_id,
           ARRAY(SELECT DISTINCT x::smallint FROM jsonb_array_elements_text(coalesce(e -> 'durations', '[]')) x ORDER BY 1) AS durations,
           (e ->> 'maxStudents')::int AS max_students
      FROM jsonb_array_elements(p_sports) e
  LOOP
    IF r.sport_id IS NULL OR r.sport_id = ANY (v_ids) THEN
      RAISE EXCEPTION 'Deportes inválidos' USING ERRCODE = 'TR002';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.sports WHERE id = r.sport_id AND is_active AND classes_enabled) THEN
      RAISE EXCEPTION 'Algún deporte elegido no admite clases' USING ERRCODE = 'TR002';
    END IF;
    IF cardinality(r.durations) = 0 OR NOT (r.durations <@ '{1,2,3,4,5,6,7,8}'::smallint[]) THEN
      RAISE EXCEPTION 'Elegí al menos una duración (de 1 a 8 horas) para cada deporte' USING ERRCODE = 'TR002';
    END IF;
    IF r.max_students IS NULL OR r.max_students NOT BETWEEN 1 AND 50 THEN
      RAISE EXCEPTION 'El cupo tiene que ser entre 1 y 50 alumnos' USING ERRCODE = 'TR002';
    END IF;
    -- Pasar a grupal exige la tarifa grupal en las franjas donde se da ese deporte
    IF r.max_students > 1 THEN
      SELECT sp.name INTO v_bad
        FROM public.trainer_slots s
        JOIN public.trainer_slot_sports ss ON ss.slot_id = s.id AND ss.sport_id = r.sport_id
        JOIN public.sports sp ON sp.id = r.sport_id
       WHERE s.trainer_id = p_trainer AND s.is_active AND s.rate_group IS NULL
       LIMIT 1;
      IF v_bad IS NOT NULL THEN
        RAISE EXCEPTION 'Para dar % en grupo, primero cargá la tarifa grupal en sus franjas de disponibilidad', v_bad
          USING ERRCODE = 'TR002';
      END IF;
    END IF;
    v_ids := v_ids || r.sport_id;
    INSERT INTO public.trainer_sports (trainer_id, sport_id, durations, max_students)
    VALUES (p_trainer, r.sport_id, r.durations, r.max_students)
    ON CONFLICT (trainer_id, sport_id) DO UPDATE SET durations = EXCLUDED.durations, max_students = EXCLUDED.max_students;
  END LOOP;

  -- No se puede quitar un deporte que todavía se da en una franja
  SELECT string_agg(DISTINCT sp.name, ', ') INTO v_used
    FROM public.trainer_slot_sports ss
    JOIN public.trainer_slots s ON s.id = ss.slot_id
    JOIN public.sports sp ON sp.id = ss.sport_id
   WHERE s.trainer_id = p_trainer AND NOT (ss.sport_id = ANY (v_ids));
  IF v_used IS NOT NULL THEN
    RAISE EXCEPTION 'Para quitar % primero sacalo de las franjas de disponibilidad', v_used USING ERRCODE = 'TR002';
  END IF;
  DELETE FROM public.trainer_sports WHERE trainer_id = p_trainer AND NOT (sport_id = ANY (v_ids));

  -- Si quedó sin algo obligatorio y estaba publicado, vuelve a borrador
  IF cardinality(public.trainer_publish_problems(p_trainer)) > 0 THEN
    UPDATE public.trainers SET status = 'DRAFT', updated_at = now() WHERE user_id = p_trainer AND status = 'PUBLISHED';
  END IF;
END;
$$;

-- 3. Perfil del entrenador: ahora recibe la configuración de cada deporte
DROP FUNCTION IF EXISTS public.trainer_upsert_profile(text, text, uuid[]);
CREATE OR REPLACE FUNCTION public.trainer_upsert_profile(p_bio text, p_experience text, p_sports jsonb)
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
  PERFORM public.trainer_apply_sports(v_me, p_sports);
  RETURN public.trainer_panel_json(v_me, true);
END;
$$;

-- 4. El admin general cambia los deportes (duración y cupo) de un entrenador
CREATE OR REPLACE FUNCTION public.admin_set_trainer_sports(p_trainer uuid, p_sports jsonb)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'No autorizado' USING ERRCODE = 'TR001';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.trainers WHERE user_id = p_trainer) THEN
    RAISE EXCEPTION 'Entrenador no encontrado' USING ERRCODE = 'TR003';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('trainer-slots:' || p_trainer::text, 0));
  PERFORM public.trainer_apply_sports(p_trainer, p_sports);
  RETURN public.trainer_panel_json(p_trainer, true);
END;
$$;

-- 5. Todo lo que leía la duración y el cupo del deporte, ahora los lee del entrenador
CREATE OR REPLACE FUNCTION public.trainer_publish_problems(p_trainer uuid)
RETURNS text[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT array_remove(ARRAY[
    CASE WHEN NOT EXISTS (SELECT 1 FROM public.trainer_sports WHERE trainer_id = p_trainer)
         THEN 'Elegí al menos un deporte' END,
    CASE WHEN NOT EXISTS (SELECT 1 FROM public.trainer_slots WHERE trainer_id = p_trainer AND is_active)
         THEN 'Cargá al menos una franja de disponibilidad' END,
    CASE WHEN EXISTS (
           SELECT 1 FROM public.trainer_slots s
             JOIN public.trainer_slot_sports ss ON ss.slot_id = s.id
             JOIN public.trainer_sports ts ON ts.trainer_id = s.trainer_id AND ts.sport_id = ss.sport_id
            WHERE s.trainer_id = p_trainer AND s.is_active AND ts.max_students > 1 AND s.rate_group IS NULL)
         THEN 'Hay franjas con deportes grupales sin tarifa grupal' END,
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
                         'maxStudents', ts.max_students, 'durations', ts.durations,
                         'classesEnabled', sp.classes_enabled) ORDER BY sp.name)
                          FROM public.trainer_sports ts JOIN public.sports sp ON sp.id = ts.sport_id
                         WHERE ts.trainer_id = t.user_id), '[]'::json),
    'slots', coalesce((SELECT json_agg(json_build_object(
                         'id', s.id, 'dayOfWeek', s.day_of_week, 'startTime', s.start_time, 'endTime', s.end_time,
                         'location', s.location, 'rateIndividual', s.rate_individual, 'rateGroup', s.rate_group,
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
        SELECT json_agg(json_build_object('id', sp.id, 'name', sp.name, 'durations', ts.durations,
                                          'maxStudents', ts.max_students) ORDER BY sp.name)
          FROM public.trainer_sports ts JOIN public.sports sp ON sp.id = ts.sport_id
         WHERE ts.trainer_id = t.user_id AND sp.is_active AND sp.classes_enabled), '[]'::json),
      'slots', coalesce((
        SELECT json_agg(json_build_object(
                 'id', s.id, 'dayOfWeek', s.day_of_week, 'startTime', s.start_time, 'endTime', s.end_time,
                 'location', s.location,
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

-- Horarios posibles (067) con la duración y el cupo del entrenador
CREATE OR REPLACE FUNCTION public.class_options(
  p_trainer uuid, p_day date, p_sport uuid, p_hours int, p_user uuid, p_horizon int DEFAULT 30
)
RETURNS TABLE (
  start_at timestamptz, end_at timestamptz, slot_id uuid, location text, is_group boolean, capacity int,
  class_id uuid, taken int, already boolean, base bigint, commission bigint, total bigint
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH sp AS (
    SELECT s.id, ts.max_students AS cap
      FROM public.sports s
      JOIN public.trainer_sports ts ON ts.sport_id = s.id AND ts.trainer_id = p_trainer
     WHERE s.id = p_sport AND s.is_active AND s.classes_enabled AND p_hours = ANY (ts.durations)
       AND public.trainer_is_public(p_trainer)
  ),
  win AS (
    SELECT s.id AS slot_id, s.location, s.rate_individual, s.rate_group, s.commission_percent,
           ((d.day::timestamp + s.start_time::time) AT TIME ZONE 'America/Argentina/Buenos_Aires') AS w_from,
           ((d.day::timestamp + s.start_time::time) AT TIME ZONE 'America/Argentina/Buenos_Aires')
             + make_interval(mins => ((public.clock_minutes(s.end_time) - public.clock_minutes(s.start_time) + 1440) % 1440)) AS w_to
      FROM public.trainer_slots s
      JOIN public.trainer_slot_sports ss ON ss.slot_id = s.id AND ss.sport_id = p_sport
      CROSS JOIN (VALUES (p_day - 1), (p_day)) AS d(day)
     WHERE s.trainer_id = p_trainer AND s.is_active
       AND s.day_of_week = extract(isodow FROM d.day)::int - 1
  ),
  cand AS (
    SELECT w.*, g.st, g.st + make_interval(hours => p_hours) AS en, sp.cap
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

-- Ajustes puntuales en funciones largas (065 / 066): el "grupal" sale del entrenador.
-- Si el texto esperado no está, la migración falla (no queda a medias).
DO $$
DECLARE
  v_def text;
  v_new text;
BEGIN
  v_def := pg_get_functiondef('public.trainer_save_slot(uuid, smallint, text, text, text, integer, integer, uuid[])'::regprocedure);
  v_new := replace(v_def,
    'SELECT 1 FROM public.sports sp WHERE sp.id = ANY (v_sports) AND sp.class_max_students > 1',
    'SELECT 1 FROM public.trainer_sports ts WHERE ts.trainer_id = v_me AND ts.sport_id = ANY (v_sports) AND ts.max_students > 1');
  IF v_new = v_def THEN
    RAISE EXCEPTION 'trainer_save_slot: no se encontró el texto a reemplazar';
  END IF;
  EXECUTE v_new;

  v_def := pg_get_functiondef('public.search_trainers(uuid, int, bigint, bigint, int, int)'::regprocedure);
  v_new := regexp_replace(v_def,
    'JOIN public\.sports sp ON sp\.id = ss\.sport_id\s+WHERE ss\.slot_id = s\.id AND sp\.class_max_students > 1',
    'JOIN public.trainer_sports tsg ON tsg.trainer_id = s.trainer_id AND tsg.sport_id = ss.sport_id WHERE ss.slot_id = s.id AND tsg.max_students > 1');
  IF v_new = v_def THEN
    RAISE EXCEPTION 'search_trainers: no se encontró el texto a reemplazar';
  END IF;
  EXECUTE v_new;
END $$;

-- 6. Permisos
REVOKE ALL ON FUNCTION public.trainer_apply_sports(uuid, jsonb)           FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.trainer_upsert_profile(text, text, jsonb)   FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_set_trainer_sports(uuid, jsonb)       FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.trainer_upsert_profile(text, text, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_trainer_sports(uuid, jsonb)     TO authenticated;

NOTIFY pgrst, 'reload schema';
