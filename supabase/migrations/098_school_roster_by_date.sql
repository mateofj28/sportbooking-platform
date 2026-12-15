-- ============================================================
-- 098 · Escuelas: los alumnos de una clase son los que estaban en la división ESE día
-- Antes una clase mostraba los alumnos que están hoy en la división: un alumno nuevo aparecía en
-- clases que ya pasaron y se le podía cargar asistencia de antes de inscribirse.
--   - school_enrollment_stints: en qué división estuvo cada alumno y desde / hasta qué día (hora AR).
--     La llena un trigger al aprobar, cambiar de división y dar de baja. Para los ya inscriptos se
--     arma desde la aprobación (los cambios de división anteriores no quedaron guardados).
--   - school_in_roster(): ¿ese alumno estaba en esa división ese día?
--   - Calendario, detalle de clase, toma de asistencia, seguimiento, novedades y estadísticas usan
--     esa regla. Las asistencias de días en que el alumno todavía no estaba no se borran: no se cuentan.
-- ============================================================

CREATE TABLE IF NOT EXISTS public.school_enrollment_stints (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  enrollment_id uuid NOT NULL REFERENCES public.school_enrollments(id) ON DELETE CASCADE,
  division_id   uuid NOT NULL REFERENCES public.school_divisions(id) ON DELETE RESTRICT,
  starts_on     date NOT NULL,
  ends_on       date,
  CONSTRAINT school_stints_order CHECK (ends_on IS NULL OR ends_on >= starts_on)
);
CREATE UNIQUE INDEX IF NOT EXISTS school_stints_one_open ON public.school_enrollment_stints(enrollment_id) WHERE ends_on IS NULL;
CREATE INDEX IF NOT EXISTS idx_school_stints_division ON public.school_enrollment_stints(division_id, starts_on);
CREATE INDEX IF NOT EXISTS idx_school_stints_enrollment ON public.school_enrollment_stints(enrollment_id);
ALTER TABLE public.school_enrollment_stints ENABLE ROW LEVEL SECURITY;   -- sin políticas: solo por funciones

-- Los ya inscriptos: desde el día de la aprobación, en su división actual
INSERT INTO public.school_enrollment_stints (enrollment_id, division_id, starts_on, ends_on)
SELECT e.id, e.division_id, public.ar_date(e.decided_at),
       CASE WHEN e.status = 'DROPPED' THEN greatest(public.ar_date(coalesce(e.ended_at, e.decided_at)), public.ar_date(e.decided_at)) END
  FROM public.school_enrollments e
 WHERE e.status IN ('ACTIVE', 'DROPPED') AND e.division_id IS NOT NULL AND e.decided_at IS NOT NULL
   AND NOT EXISTS (SELECT 1 FROM public.school_enrollment_stints t WHERE t.enrollment_id = e.id);

CREATE OR REPLACE FUNCTION public.school_in_roster(p_enrollment uuid, p_division uuid, p_date date)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.school_enrollment_stints t
                  WHERE t.enrollment_id = p_enrollment AND t.division_id = p_division
                    AND t.starts_on <= p_date AND (t.ends_on IS NULL OR t.ends_on >= p_date));
$$;

-- Cantidad de alumnos de una división un día dado
CREATE OR REPLACE FUNCTION public.school_roster_count(p_division uuid, p_date date)
RETURNS int LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT count(*)::int FROM public.school_enrollment_stints t
   WHERE t.division_id = p_division AND t.starts_on <= p_date AND (t.ends_on IS NULL OR t.ends_on >= p_date);
$$;

-- Registro de divisiones: aprobar abre, cambiar de división cierra y abre, dar de baja cierra
CREATE OR REPLACE FUNCTION public.school_track_stints()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_today date := public.ar_date(now());
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status = 'ACTIVE' AND NEW.division_id IS NOT NULL THEN
      INSERT INTO public.school_enrollment_stints (enrollment_id, division_id, starts_on) VALUES (NEW.id, NEW.division_id, v_today);
    END IF;
    RETURN NULL;
  END IF;
  IF NEW.status = 'ACTIVE' AND OLD.status IS DISTINCT FROM 'ACTIVE' THEN
    -- Aprobación
    INSERT INTO public.school_enrollment_stints (enrollment_id, division_id, starts_on) VALUES (NEW.id, NEW.division_id, v_today);
  ELSIF OLD.status = 'ACTIVE' AND NEW.status IS DISTINCT FROM 'ACTIVE' THEN
    -- Baja: estuvo hasta hoy inclusive
    UPDATE public.school_enrollment_stints SET ends_on = v_today WHERE enrollment_id = NEW.id AND ends_on IS NULL;
  ELSIF NEW.status = 'ACTIVE' AND NEW.division_id IS DISTINCT FROM OLD.division_id THEN
    -- Cambio de división: si el tramo abierto empezó hoy, solo se corrige la división
    UPDATE public.school_enrollment_stints SET division_id = NEW.division_id
     WHERE enrollment_id = NEW.id AND ends_on IS NULL AND starts_on = v_today;
    IF NOT FOUND THEN
      UPDATE public.school_enrollment_stints SET ends_on = v_today - 1 WHERE enrollment_id = NEW.id AND ends_on IS NULL;
      INSERT INTO public.school_enrollment_stints (enrollment_id, division_id, starts_on) VALUES (NEW.id, NEW.division_id, v_today);
    END IF;
  END IF;
  RETURN NULL;
END;
$$;
DROP TRIGGER IF EXISTS school_track_stints ON public.school_enrollments;
CREATE TRIGGER school_track_stints AFTER INSERT OR UPDATE OF status, division_id ON public.school_enrollments
  FOR EACH ROW EXECUTE FUNCTION public.school_track_stints();

-- Calendario: presentes y alumnos según quiénes estaban ese día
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
      'marked', (SELECT count(*) FROM public.school_attendance a
                  WHERE a.class_id = c.id AND public.school_in_roster(a.enrollment_id, d.id, g.day::date)),
      'present', (SELECT count(*) FROM public.school_attendance a
                   WHERE a.class_id = c.id AND a.status = 'PRESENT' AND public.school_in_roster(a.enrollment_id, d.id, g.day::date)),
      'roster', public.school_roster_count(d.id, g.day::date))
    ORDER BY g.day, h.start_time, d.name)
    FROM generate_series(p_from, p_from + (coalesce(p_days, 7) - 1), interval '1 day') g(day)
    JOIN public.school_division_schedules h ON h.day_of_week = extract(isodow FROM g.day)::int - 1
    JOIN public.school_divisions d ON d.id = h.division_id AND d.school_id = p_school AND d.is_active
                                   AND (p_division IS NULL OR d.id = p_division)
    LEFT JOIN public.school_classes c ON c.division_id = d.id AND c.class_date = g.day::date AND c.start_time = h.start_time
  ), '[]'::json);
END;
$$;

-- Detalle de una clase: solo los alumnos que estaban en la división ese día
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
     WHERE public.school_in_roster(e.id, p_division, p_date)), '[]'::json)
  );
END;
$$;

-- Asistencia: solo de alumnos que estaban en la división ese día
DO $$
DECLARE
  v_def text := pg_get_functiondef('public.school_mark_attendance(uuid, date, text, jsonb)'::regprocedure);
  v_new text;
BEGIN
  v_new := regexp_replace(v_def,
    'IF NOT EXISTS \(SELECT 1 FROM public\.school_enrollments e WHERE e\.id = \(it ->> ''enrollmentId''\)::uuid AND e\.school_id = v_school\s+AND \(e\.division_id = p_division OR EXISTS \(SELECT 1 FROM public\.school_attendance a\s+WHERE a\.class_id = v_class AND a\.enrollment_id = e\.id\)\)\) THEN\s+RAISE EXCEPTION ''Hay un alumno que no es de esta división'' USING ERRCODE = ''SC002'';',
    'IF NOT public.school_in_roster((it ->> ''enrollmentId'')::uuid, p_division, p_date) THEN
      RAISE EXCEPTION ''Hay un alumno que no estaba en esta división ese día'' USING ERRCODE = ''SC002'';');
  IF v_new = v_def THEN RAISE EXCEPTION '098: no se encontró la validación de alumnos en school_mark_attendance'; END IF;
  EXECUTE v_new;
END $$;

-- Asistencia de un alumno (seguimiento del panel y del padre): solo clases en que estaba en esa división
CREATE OR REPLACE FUNCTION public.school_attendance_json(p_enrollment uuid, p_only_shared boolean)
RETURNS json LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH v AS (
    SELECT c.class_date, c.start_time, a.status
      FROM public.school_attendance a JOIN public.school_classes c ON c.id = a.class_id
     WHERE a.enrollment_id = p_enrollment AND public.school_in_roster(a.enrollment_id, c.division_id, c.class_date)
  )
  SELECT json_build_object(
    'present', (SELECT count(*) FROM v WHERE status = 'PRESENT'),
    'absent',  (SELECT count(*) FROM v WHERE status = 'ABSENT'),
    'excused', (SELECT count(*) FROM v WHERE status = 'EXCUSED'),
    'items', coalesce((SELECT json_agg(json_build_object('date', x.class_date, 'startTime', x.start_time, 'status', x.status) ORDER BY x.class_date DESC)
                        FROM (SELECT * FROM v ORDER BY class_date DESC LIMIT 30) x), '[]'::json));
$$;

-- Novedades del padre: actividades compartidas solo de clases desde que su hijo está en la división
DO $$
DECLARE
  v_def text := pg_get_functiondef('public.my_school_alerts()'::regprocedure);
  v_new text;
BEGIN
  v_new := replace(v_def,
    'AND ((c.activity_shared AND c.activity_at > v_seen)',
    'AND public.school_in_roster(e.id, c.division_id, c.class_date)
             AND ((c.activity_shared AND c.activity_at > v_seen)');
  IF v_new = v_def THEN RAISE EXCEPTION '098: no se encontró el filtro de novedades en my_school_alerts'; END IF;
  EXECUTE v_new;
END $$;

-- Seguimiento del padre: actividades de las clases en que su hijo estaba (también de una división anterior)
DO $$
DECLARE
  v_def text := pg_get_functiondef('public.my_school_feed(uuid)'::regprocedure);
  v_new text;
BEGIN
  v_new := regexp_replace(v_def,
    'WHERE c\.division_id = e\.division_id AND c\.activity_shared AND c\.activity IS NOT NULL\s+AND c\.class_date >= public\.ar_date\(coalesce\(e\.decided_at, e\.requested_at\)\)',
    'WHERE c.activity_shared AND c.activity IS NOT NULL AND public.school_in_roster(e.id, c.division_id, c.class_date)');
  IF v_new = v_def THEN RAISE EXCEPTION '098: no se encontró el filtro de actividades en my_school_feed'; END IF;
  EXECUTE v_new;
END $$;

-- Estadísticas: la asistencia cuenta solo alumnos que estaban en la división ese día
DO $$
DECLARE
  v_def text := pg_get_functiondef('public.get_school_stats(uuid, text, text, text)'::regprocedure);
  v_new text;
BEGIN
  v_new := replace(v_def,
    'JOIN public.school_classes c ON c.id = a.class_id AND c.status = ''NORMAL''',
    'JOIN public.school_classes c ON c.id = a.class_id AND c.status = ''NORMAL''
                                    AND public.school_in_roster(a.enrollment_id, c.division_id, c.class_date)');
  v_new := replace(v_new,
    'WHERE c.status = ''NORMAL'' AND EXISTS (SELECT 1 FROM public.school_attendance a WHERE a.class_id = c.id)',
    'WHERE c.status = ''NORMAL'' AND EXISTS (SELECT 1 FROM public.school_attendance a WHERE a.class_id = c.id
                                                  AND public.school_in_roster(a.enrollment_id, c.division_id, c.class_date))');
  IF position('school_in_roster(a.enrollment_id, c.division_id, c.class_date)' IN v_new) = 0
     OR (length(v_new) - length(replace(v_new, 'school_in_roster', ''))) / length('school_in_roster') <> 2 THEN
    RAISE EXCEPTION '098: no se pudo actualizar get_school_stats';
  END IF;
  EXECUTE v_new;
END $$;

REVOKE ALL ON FUNCTION public.school_track_stints() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.school_in_roster(uuid, uuid, date) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.school_roster_count(uuid, date) FROM PUBLIC, anon, authenticated;

NOTIFY pgrst, 'reload schema';
