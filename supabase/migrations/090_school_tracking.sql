-- ============================================================
-- 090 · Escuelas de fútbol — Etapa 4: clases, asistencia, actividad y observaciones
-- Spec: .kiro/specs/escuela-futbol (F5, F21, F22, F24; Req. 9, 10)
--
-- Cada fecha de cada horario semanal de una división es una clase. La fila se crea recién al
-- abrirla (asistencia, actividad o suspensión): no se generan por adelantado.
-- Administradores y profesores con usuario toman asistencia (corregible sin límite de días, nunca
-- de fechas futuras), cargan la actividad del día y escriben observaciones. Actividad y
-- observaciones son internas, con opción de compartir con el adulto responsable.
-- Suspender una fecha (feriado, lluvia) es del administrador y se avisa por email.
-- ============================================================

-- 1. Tipos y tablas
DO $$ BEGIN CREATE TYPE public.school_class_status AS ENUM ('NORMAL', 'SUSPENDED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.school_attendance_status AS ENUM ('PRESENT', 'ABSENT', 'EXCUSED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS public.school_classes (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  division_id      uuid NOT NULL REFERENCES public.school_divisions(id) ON DELETE RESTRICT,
  schedule_id      uuid REFERENCES public.school_division_schedules(id) ON DELETE SET NULL,
  class_date       date NOT NULL,
  start_time       text NOT NULL CHECK (start_time ~ '^([01][0-9]|2[0-3]):(00|30)$'),
  end_time         text NOT NULL CHECK (end_time   ~ '^([01][0-9]|2[0-3]):(00|30)$'),
  status           public.school_class_status NOT NULL DEFAULT 'NORMAL',
  suspend_reason   text CHECK (suspend_reason IS NULL OR char_length(btrim(suspend_reason)) BETWEEN 3 AND 300),
  activity         text CHECK (activity IS NULL OR char_length(activity) <= 1000),
  activity_shared  boolean NOT NULL DEFAULT false,
  activity_by      uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  activity_at      timestamptz,
  created_by       uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at       timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT school_classes_suspension CHECK ((status = 'SUSPENDED') = (suspend_reason IS NOT NULL)),
  CONSTRAINT school_classes_one UNIQUE (division_id, class_date, start_time)
);
CREATE INDEX IF NOT EXISTS idx_school_classes_division_date ON public.school_classes(division_id, class_date);

CREATE TABLE IF NOT EXISTS public.school_attendance (
  class_id      uuid NOT NULL REFERENCES public.school_classes(id) ON DELETE CASCADE,
  enrollment_id uuid NOT NULL REFERENCES public.school_enrollments(id) ON DELETE RESTRICT,
  status        public.school_attendance_status NOT NULL,
  marked_by     uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  marked_at     timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (class_id, enrollment_id)
);
CREATE INDEX IF NOT EXISTS idx_school_attendance_enrollment ON public.school_attendance(enrollment_id);

CREATE TABLE IF NOT EXISTS public.school_observations (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id     uuid NOT NULL REFERENCES public.schools(id) ON DELETE RESTRICT,
  enrollment_id uuid NOT NULL REFERENCES public.school_enrollments(id) ON DELETE RESTRICT,
  author_id     uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  body          text NOT NULL CHECK (char_length(btrim(body)) BETWEEN 1 AND 1000),
  shared        boolean NOT NULL DEFAULT false,
  created_at    timestamptz NOT NULL DEFAULT now(),
  edited_at     timestamptz
);
CREATE INDEX IF NOT EXISTS idx_school_observations_enrollment ON public.school_observations(enrollment_id, created_at DESC);

-- Última vez que el padre vio el seguimiento (punto azul de novedades)
CREATE TABLE IF NOT EXISTS public.school_feed_seen (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  seen_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.school_classes      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.school_attendance   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.school_observations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.school_feed_seen    ENABLE ROW LEVEL SECURITY;   -- todas sin políticas: solo por funciones

ALTER TABLE public.school_email_queue DROP CONSTRAINT IF EXISTS school_email_queue_kind_check;
ALTER TABLE public.school_email_queue ADD CONSTRAINT school_email_queue_kind_check CHECK (kind IN (
  'APPLICATION_NEW', 'APPLICATION_APPROVED', 'APPLICATION_REJECTED', 'APPROVAL_NEEDS_CREDITS',
  'FEE_GENERATED', 'FEE_DUE_SOON', 'FEE_OVERDUE', 'FEE_PAID',
  'OBSERVATION_SHARED', 'ACTIVITY_SHARED', 'CLASS_SUSPENDED'
));

-- 2. Clase de una división en una fecha y hora: la busca o la crea (tiene que coincidir con un horario)
CREATE OR REPLACE FUNCTION public.school_ensure_class(p_division uuid, p_date date, p_start text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_id uuid; h record;
BEGIN
  SELECT id INTO v_id FROM public.school_classes WHERE division_id = p_division AND class_date = p_date AND start_time = p_start;
  IF v_id IS NOT NULL THEN RETURN v_id; END IF;
  SELECT * INTO h FROM public.school_division_schedules
   WHERE division_id = p_division AND start_time = p_start AND day_of_week = extract(isodow FROM p_date)::int - 1;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Esa división no tiene clase ese día a esa hora' USING ERRCODE = 'SC002';
  END IF;
  INSERT INTO public.school_classes (division_id, schedule_id, class_date, start_time, end_time, created_by)
  VALUES (p_division, h.id, p_date, h.start_time, h.end_time, auth.uid())
  ON CONFLICT (division_id, class_date, start_time) DO NOTHING
  RETURNING id INTO v_id;
  IF v_id IS NULL THEN
    SELECT id INTO v_id FROM public.school_classes WHERE division_id = p_division AND class_date = p_date AND start_time = p_start;
  END IF;
  RETURN v_id;
END;
$$;

-- 3. Semana (o rango hasta 31 días) de clases de la escuela: fechas de los horarios + lo cargado
CREATE OR REPLACE FUNCTION public.school_calendar(p_school uuid, p_from date, p_days int DEFAULT 7, p_division uuid DEFAULT NULL)
RETURNS json LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public.require_school_member(p_school);
  IF p_from IS NULL OR coalesce(p_days, 7) NOT BETWEEN 1 AND 31 THEN
    RAISE EXCEPTION 'Rango de fechas inválido' USING ERRCODE = 'SC002';
  END IF;
  RETURN coalesce((SELECT json_agg(json_build_object(
      'divisionId', d.id, 'divisionName', d.name, 'date', g.day::date, 'startTime', h.start_time, 'endTime', h.end_time,
      'classId', c.id, 'status', coalesce(c.status, 'NORMAL'), 'suspendReason', c.suspend_reason,
      'hasActivity', c.activity IS NOT NULL AND btrim(c.activity) <> '', 'activityShared', coalesce(c.activity_shared, false),
      'marked', (SELECT count(*) FROM public.school_attendance a WHERE a.class_id = c.id),
      'present', (SELECT count(*) FROM public.school_attendance a WHERE a.class_id = c.id AND a.status = 'PRESENT'),
      'roster', public.school_division_taken(d.id))
    ORDER BY g.day, h.start_time, d.name)
    FROM generate_series(p_from, p_from + (coalesce(p_days, 7) - 1), interval '1 day') g(day)
    JOIN public.school_division_schedules h ON h.day_of_week = extract(isodow FROM g.day)::int - 1
    JOIN public.school_divisions d ON d.id = h.division_id AND d.school_id = p_school AND d.is_active
                                   AND (p_division IS NULL OR d.id = p_division)
    LEFT JOIN public.school_classes c ON c.division_id = d.id AND c.class_date = g.day::date AND c.start_time = h.start_time
  ), '[]'::json);
END;
$$;

-- 4. Detalle de una clase (aunque todavía no esté creada): datos + alumnos activos con su asistencia
CREATE OR REPLACE FUNCTION public.school_class_detail(p_division uuid, p_date date, p_start text)
RETURNS json LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_school uuid := public.school_of_division(p_division); c record; v_end text;
BEGIN
  IF v_school IS NULL THEN RAISE EXCEPTION 'División no encontrada' USING ERRCODE = 'SC003'; END IF;
  PERFORM public.require_school_member(v_school);
  SELECT * INTO c FROM public.school_classes WHERE division_id = p_division AND class_date = p_date AND start_time = p_start;
  SELECT end_time INTO v_end FROM public.school_division_schedules
   WHERE division_id = p_division AND start_time = p_start AND day_of_week = extract(isodow FROM p_date)::int - 1;
  RETURN json_build_object(
    'divisionId', p_division, 'divisionName', (SELECT name FROM public.school_divisions WHERE id = p_division),
    'date', p_date, 'startTime', p_start, 'endTime', coalesce(c.end_time, v_end),
    'classId', c.id, 'status', coalesce(c.status, 'NORMAL'), 'suspendReason', c.suspend_reason,
    'activity', c.activity, 'activityShared', coalesce(c.activity_shared, false),
    'activityBy', public.person_name(c.activity_by), 'activityAt', c.activity_at,
    'isFuture', p_date > public.ar_date(now()),
    'roster', coalesce((SELECT json_agg(json_build_object(
        'enrollmentId', e.id, 'firstName', st.first_name, 'lastName', st.last_name, 'age', public.age_years(st.birth_date),
        'status', a.status, 'markedBy', public.person_name(a.marked_by), 'markedAt', a.marked_at)
      ORDER BY st.last_name, st.first_name)
      FROM public.school_enrollments e
      JOIN public.students st ON st.id = e.student_id
      LEFT JOIN public.school_attendance a ON a.enrollment_id = e.id AND a.class_id = c.id
     WHERE (e.division_id = p_division AND e.status = 'ACTIVE') OR a.class_id IS NOT NULL), '[]'::json)
  );
END;
$$;

-- 5. Asistencia (Req. 10.2): administradores y profesores; nunca fechas futuras; corregible siempre.
--    p_items = [{ "enrollmentId": "...", "status": "PRESENT" | "ABSENT" | "EXCUSED" }]
CREATE OR REPLACE FUNCTION public.school_mark_attendance(p_division uuid, p_date date, p_start text, p_items jsonb)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_school uuid := public.school_of_division(p_division); v_class uuid; it jsonb; v_n int := 0;
BEGIN
  IF v_school IS NULL THEN RAISE EXCEPTION 'División no encontrada' USING ERRCODE = 'SC003'; END IF;
  PERFORM public.require_school_member(v_school);
  IF p_date > public.ar_date(now()) THEN
    RAISE EXCEPTION 'No se puede tomar asistencia de una clase que todavía no pasó' USING ERRCODE = 'SC002';
  END IF;
  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' THEN RAISE EXCEPTION 'Formato inválido' USING ERRCODE = 'SC002'; END IF;
  v_class := public.school_ensure_class(p_division, p_date, p_start);
  IF (SELECT status FROM public.school_classes WHERE id = v_class) = 'SUSPENDED' THEN
    RAISE EXCEPTION 'La clase está suspendida' USING ERRCODE = 'SC004';
  END IF;
  FOR it IN SELECT * FROM jsonb_array_elements(p_items) LOOP
    IF it ->> 'status' NOT IN ('PRESENT', 'ABSENT', 'EXCUSED') THEN
      RAISE EXCEPTION 'Estado de asistencia inválido' USING ERRCODE = 'SC002';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.school_enrollments e WHERE e.id = (it ->> 'enrollmentId')::uuid AND e.school_id = v_school
                    AND (e.division_id = p_division OR EXISTS (SELECT 1 FROM public.school_attendance a
                          WHERE a.class_id = v_class AND a.enrollment_id = e.id))) THEN
      RAISE EXCEPTION 'Hay un alumno que no es de esta división' USING ERRCODE = 'SC002';
    END IF;
    INSERT INTO public.school_attendance (class_id, enrollment_id, status, marked_by)
    VALUES (v_class, (it ->> 'enrollmentId')::uuid, (it ->> 'status')::public.school_attendance_status, auth.uid())
    ON CONFLICT (class_id, enrollment_id) DO UPDATE SET status = EXCLUDED.status, marked_by = EXCLUDED.marked_by, marked_at = now();
    v_n := v_n + 1;
  END LOOP;
  RETURN json_build_object('saved', v_n, 'classId', v_class);
END;
$$;

-- Aviso por email a los adultos de los alumnos activos de una división (interna)
CREATE OR REPLACE FUNCTION public.school_notify_division(p_division uuid, p_kind text, p_data jsonb)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  INSERT INTO public.school_email_queue (kind, to_user, data)
  SELECT p_kind, st.guardian_id,
         p_data || jsonb_build_object('student', btrim(st.first_name || ' ' || st.last_name), 'school', s.name, 'division', d.name)
    FROM public.school_enrollments e
    JOIN public.students st ON st.id = e.student_id
    JOIN public.school_divisions d ON d.id = e.division_id
    JOIN public.schools s ON s.id = e.school_id
   WHERE e.division_id = p_division AND e.status = 'ACTIVE';
$$;

-- 6. Actividad del día (Req. 10.3): interna o compartida. Al compartirla se avisa a los adultos.
CREATE OR REPLACE FUNCTION public.school_save_activity(p_division uuid, p_date date, p_start text, p_text text, p_shared boolean)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_school uuid := public.school_of_division(p_division); v_class uuid; v_was boolean; v_text text := NULLIF(btrim(coalesce(p_text, '')), '');
BEGIN
  IF v_school IS NULL THEN RAISE EXCEPTION 'División no encontrada' USING ERRCODE = 'SC003'; END IF;
  PERFORM public.require_school_member(v_school);
  IF char_length(coalesce(v_text, '')) > 1000 THEN RAISE EXCEPTION 'La actividad puede tener hasta 1000 caracteres' USING ERRCODE = 'SC002'; END IF;
  v_class := public.school_ensure_class(p_division, p_date, p_start);
  SELECT activity_shared AND activity IS NOT NULL INTO v_was FROM public.school_classes WHERE id = v_class FOR UPDATE;
  UPDATE public.school_classes
     SET activity = v_text, activity_shared = coalesce(p_shared, false) AND v_text IS NOT NULL,
         activity_by = auth.uid(), activity_at = now()
   WHERE id = v_class;
  IF coalesce(p_shared, false) AND v_text IS NOT NULL AND NOT coalesce(v_was, false) THEN
    PERFORM public.school_notify_division(p_division, 'ACTIVITY_SHARED', jsonb_build_object('date', p_date, 'text', left(v_text, 500)));
  END IF;
  RETURN json_build_object('saved', true, 'classId', v_class);
END;
$$;

-- 7. Suspender o reactivar una fecha (F22): solo administradores; se avisa al suspender
CREATE OR REPLACE FUNCTION public.school_suspend_class(p_division uuid, p_date date, p_start text, p_suspend boolean, p_reason text)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_school uuid := public.school_of_division(p_division); v_class uuid;
BEGIN
  IF v_school IS NULL THEN RAISE EXCEPTION 'División no encontrada' USING ERRCODE = 'SC003'; END IF;
  PERFORM public.require_school_admin(v_school);
  IF p_date > public.ar_date(now()) + 90 THEN RAISE EXCEPTION 'Se puede suspender hasta 90 días adelante' USING ERRCODE = 'SC002'; END IF;
  v_class := public.school_ensure_class(p_division, p_date, p_start);
  IF p_suspend THEN
    IF char_length(btrim(coalesce(p_reason, ''))) NOT BETWEEN 3 AND 300 THEN
      RAISE EXCEPTION 'Escribí el motivo (entre 3 y 300 caracteres)' USING ERRCODE = 'SC002';
    END IF;
    IF EXISTS (SELECT 1 FROM public.school_attendance WHERE class_id = v_class) THEN
      RAISE EXCEPTION 'La clase ya tiene asistencia tomada: no se puede suspender' USING ERRCODE = 'SC004';
    END IF;
    UPDATE public.school_classes SET status = 'SUSPENDED', suspend_reason = btrim(p_reason) WHERE id = v_class AND status = 'NORMAL';
    IF FOUND THEN
      PERFORM public.school_notify_division(p_division, 'CLASS_SUSPENDED', jsonb_build_object('date', p_date, 'start', p_start, 'reason', btrim(p_reason)));
    END IF;
  ELSE
    UPDATE public.school_classes SET status = 'NORMAL', suspend_reason = NULL WHERE id = v_class;
  END IF;
  RETURN json_build_object('suspended', coalesce(p_suspend, false), 'classId', v_class);
END;
$$;

-- 8. Observaciones (Req. 10.4): administradores y profesores. El autor (o un administrador) edita o borra.
CREATE OR REPLACE FUNCTION public.school_save_observation(p_enrollment uuid, p_id uuid, p_body text, p_shared boolean)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e record; o record; v_body text := btrim(coalesce(p_body, '')); v_id uuid := p_id; v_was_shared boolean := false;
BEGIN
  SELECT * INTO e FROM public.school_enrollments WHERE id = p_enrollment;
  IF NOT FOUND THEN RAISE EXCEPTION 'Alumno no encontrado' USING ERRCODE = 'SC003'; END IF;
  PERFORM public.require_school_member(e.school_id);
  IF char_length(v_body) NOT BETWEEN 1 AND 1000 THEN RAISE EXCEPTION 'La observación tiene que tener entre 1 y 1000 caracteres' USING ERRCODE = 'SC002'; END IF;
  IF p_id IS NULL THEN
    INSERT INTO public.school_observations (school_id, enrollment_id, author_id, body, shared)
    VALUES (e.school_id, p_enrollment, auth.uid(), v_body, coalesce(p_shared, false)) RETURNING id INTO v_id;
  ELSE
    SELECT * INTO o FROM public.school_observations WHERE id = p_id AND enrollment_id = p_enrollment FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Observación no encontrada' USING ERRCODE = 'SC003'; END IF;
    IF o.author_id IS DISTINCT FROM auth.uid() AND NOT (public.is_admin() OR public.my_school_kind(e.school_id) = 'ADMIN') THEN
      RAISE EXCEPTION 'Solo el autor o un administrador puede editarla' USING ERRCODE = 'SC001';
    END IF;
    v_was_shared := o.shared;
    UPDATE public.school_observations SET body = v_body, shared = coalesce(p_shared, false), edited_at = now() WHERE id = p_id;
  END IF;
  -- Aviso al adulto al compartirla (nueva compartida, o pasó de interna a compartida)
  IF coalesce(p_shared, false) AND NOT v_was_shared THEN
    INSERT INTO public.school_email_queue (kind, to_user, data)
    SELECT 'OBSERVATION_SHARED', st.guardian_id, jsonb_build_object('school', s.name, 'student', btrim(st.first_name || ' ' || st.last_name),
           'author', public.person_name(auth.uid()), 'text', left(v_body, 500))
      FROM public.students st JOIN public.schools s ON s.id = e.school_id WHERE st.id = e.student_id;
  END IF;
  RETURN json_build_object('saved', true, 'id', v_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.school_delete_observation(p_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE o record;
BEGIN
  SELECT * INTO o FROM public.school_observations WHERE id = p_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Observación no encontrada' USING ERRCODE = 'SC003'; END IF;
  PERFORM public.require_school_member(o.school_id);
  IF o.author_id IS DISTINCT FROM auth.uid() AND NOT (public.is_admin() OR public.my_school_kind(o.school_id) = 'ADMIN') THEN
    RAISE EXCEPTION 'Solo el autor o un administrador puede borrarla' USING ERRCODE = 'SC001';
  END IF;
  DELETE FROM public.school_observations WHERE id = p_id;
END;
$$;

-- 9. Seguimiento de un alumno para la escuela: observaciones (todas) y asistencias
CREATE OR REPLACE FUNCTION public.school_student_tracking(p_enrollment uuid)
RETURNS json LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE e record;
BEGIN
  SELECT * INTO e FROM public.school_enrollments WHERE id = p_enrollment;
  IF NOT FOUND THEN RAISE EXCEPTION 'Alumno no encontrado' USING ERRCODE = 'SC003'; END IF;
  PERFORM public.require_school_member(e.school_id);
  RETURN json_build_object(
    'observations', coalesce((SELECT json_agg(json_build_object('id', o.id, 'body', o.body, 'shared', o.shared,
        'author', public.person_name(o.author_id), 'mine', o.author_id = auth.uid(), 'createdAt', o.created_at, 'editedAt', o.edited_at)
      ORDER BY o.created_at DESC) FROM public.school_observations o WHERE o.enrollment_id = p_enrollment), '[]'::json),
    'attendance', public.school_attendance_json(p_enrollment, false)
  );
END;
$$;

-- Asistencias de un alumno (las 30 últimas) + resumen
CREATE OR REPLACE FUNCTION public.school_attendance_json(p_enrollment uuid, p_only_shared boolean)
RETURNS json LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT json_build_object(
    'present', count(*) FILTER (WHERE a.status = 'PRESENT'),
    'absent', count(*) FILTER (WHERE a.status = 'ABSENT'),
    'excused', count(*) FILTER (WHERE a.status = 'EXCUSED'),
    'items', coalesce((SELECT json_agg(json_build_object('date', x.class_date, 'startTime', x.start_time, 'status', x.status) ORDER BY x.class_date DESC)
                        FROM (SELECT c.class_date, c.start_time, a2.status FROM public.school_attendance a2
                                JOIN public.school_classes c ON c.id = a2.class_id
                               WHERE a2.enrollment_id = p_enrollment ORDER BY c.class_date DESC LIMIT 30) x), '[]'::json))
    FROM public.school_attendance a WHERE a.enrollment_id = p_enrollment;
$$;

-- 10. Padre: seguimiento compartido de su hijo (Req. 10.6): asistencias, actividades y observaciones compartidas,
--     y clases suspendidas de su división. Al abrirlo se marca como visto (punto azul).
CREATE OR REPLACE FUNCTION public.my_school_feed(p_enrollment uuid)
RETURNS json LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE e record;
BEGIN
  SELECT en.* INTO e FROM public.school_enrollments en JOIN public.students st ON st.id = en.student_id
   WHERE en.id = p_enrollment AND st.guardian_id = auth.uid();
  IF NOT FOUND THEN RAISE EXCEPTION 'Alumno no encontrado' USING ERRCODE = 'SC003'; END IF;
  RETURN json_build_object(
    'attendance', public.school_attendance_json(p_enrollment, true),
    'activities', coalesce((SELECT json_agg(json_build_object('date', c.class_date, 'startTime', c.start_time, 'text', c.activity,
        'by', public.person_name(c.activity_by)) ORDER BY c.class_date DESC)
      FROM (SELECT * FROM public.school_classes c WHERE c.division_id = e.division_id AND c.activity_shared AND c.activity IS NOT NULL
              AND c.class_date >= public.ar_date(coalesce(e.decided_at, e.requested_at)) ORDER BY c.class_date DESC LIMIT 30) c), '[]'::json),
    'observations', coalesce((SELECT json_agg(json_build_object('body', o.body, 'author', public.person_name(o.author_id),
        'createdAt', o.created_at) ORDER BY o.created_at DESC)
      FROM public.school_observations o WHERE o.enrollment_id = p_enrollment AND o.shared), '[]'::json),
    'suspended', coalesce((SELECT json_agg(json_build_object('date', c.class_date, 'startTime', c.start_time, 'reason', c.suspend_reason) ORDER BY c.class_date)
      FROM public.school_classes c WHERE c.division_id = e.division_id AND c.status = 'SUSPENDED' AND c.class_date >= public.ar_date(now())), '[]'::json)
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.mark_school_feed_seen()
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  INSERT INTO public.school_feed_seen (user_id, seen_at) VALUES (auth.uid(), now())
  ON CONFLICT (user_id) DO UPDATE SET seen_at = now();
$$;

-- 11. Avisos del padre (089) + novedades compartidas sin ver (actividades, observaciones, suspensiones)
CREATE OR REPLACE FUNCTION public.my_school_alerts()
RETURNS json LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_seen timestamptz := coalesce((SELECT seen_at FROM public.school_feed_seen WHERE user_id = auth.uid()), '-infinity');
        v_fees record; v_news int;
BEGIN
  SELECT count(*) FILTER (WHERE f.status = 'PENDING') AS due, count(*) FILTER (WHERE f.status = 'OVERDUE') AS overdue,
         coalesce(sum(f.total_amount), 0) AS total
    INTO v_fees
    FROM public.school_fees f
    JOIN public.school_enrollments e ON e.id = f.enrollment_id
    JOIN public.students st ON st.id = e.student_id
   WHERE st.guardian_id = auth.uid() AND f.status IN ('PENDING', 'OVERDUE');
  SELECT (SELECT count(*) FROM public.school_observations o JOIN public.school_enrollments e ON e.id = o.enrollment_id
            JOIN public.students st ON st.id = e.student_id
           WHERE st.guardian_id = auth.uid() AND o.shared AND coalesce(o.edited_at, o.created_at) > v_seen)
       + (SELECT count(*) FROM public.school_classes c JOIN public.school_enrollments e ON e.division_id = c.division_id AND e.status = 'ACTIVE'
            JOIN public.students st ON st.id = e.student_id
           WHERE st.guardian_id = auth.uid()
             AND ((c.activity_shared AND c.activity_at > v_seen) OR (c.status = 'SUSPENDED' AND c.created_at > v_seen AND c.class_date >= public.ar_date(now()))))
    INTO v_news;
  RETURN json_build_object('due', v_fees.due, 'overdue', v_fees.overdue, 'total', v_fees.total, 'news', v_news);
END;
$$;

-- 12. Permisos
DO $$
DECLARE f text;
BEGIN
  FOREACH f IN ARRAY ARRAY['school_ensure_class(uuid, date, text)', 'school_notify_division(uuid, text, jsonb)',
                           'school_attendance_json(uuid, boolean)'] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION public.%s FROM PUBLIC, anon, authenticated', f);
  END LOOP;
  FOREACH f IN ARRAY ARRAY[
    'school_calendar(uuid, date, int, uuid)', 'school_class_detail(uuid, date, text)',
    'school_mark_attendance(uuid, date, text, jsonb)', 'school_save_activity(uuid, date, text, text, boolean)',
    'school_suspend_class(uuid, date, text, boolean, text)', 'school_save_observation(uuid, uuid, text, boolean)',
    'school_delete_observation(uuid)', 'school_student_tracking(uuid)', 'my_school_feed(uuid)', 'mark_school_feed_seen()',
    'my_school_alerts()'
  ] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION public.%s FROM PUBLIC, anon', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION public.%s TO authenticated', f);
  END LOOP;
END $$;

NOTIFY pgrst, 'reload schema';
