-- ============================================================
-- 106 · Mis hijos: punto azul en "Ver seguimiento" de cada inscripción
--
-- Hasta ahora había una sola marca de "visto" para todos los hijos. Ahora cada inscripción tiene la suya:
--   - school_enrollment_seen: última vez que el adulto abrió el seguimiento de esa inscripción.
--   - school_enrollment_news(id): novedades sin ver = observaciones compartidas (nuevas o editadas),
--     actividades compartidas y clases suspendidas próximas, posteriores a esa vez.
--   - my_students devuelve `news` por inscripción; my_school_alerts suma las de todos los hijos.
--   - mark_school_feed_seen(p_enrollment) marca solo esa inscripción.
-- Lo que ya existía se marca como visto para no avisar de lo viejo.
-- ============================================================

CREATE TABLE IF NOT EXISTS public.school_enrollment_seen (
  user_id       uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  enrollment_id uuid NOT NULL REFERENCES public.school_enrollments(id) ON DELETE CASCADE,
  seen_at       timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, enrollment_id)
);
ALTER TABLE public.school_enrollment_seen ENABLE ROW LEVEL SECURITY;   -- sin políticas: solo por funciones

INSERT INTO public.school_enrollment_seen (user_id, enrollment_id, seen_at)
SELECT st.guardian_id, e.id, now()
  FROM public.school_enrollments e JOIN public.students st ON st.id = e.student_id
ON CONFLICT DO NOTHING;

-- Novedades sin ver de una inscripción (uso interno: la llaman my_students y my_school_alerts)
CREATE OR REPLACE FUNCTION public.school_enrollment_news(p_enrollment uuid)
RETURNS int LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH e AS (
    SELECT en.id, en.division_id, en.status, st.guardian_id,
           coalesce((SELECT v.seen_at FROM public.school_enrollment_seen v
                      WHERE v.user_id = st.guardian_id AND v.enrollment_id = en.id), '-infinity'::timestamptz) AS seen
      FROM public.school_enrollments en JOIN public.students st ON st.id = en.student_id
     WHERE en.id = p_enrollment)
  SELECT ((SELECT count(*) FROM public.school_observations o, e
            WHERE o.enrollment_id = e.id AND o.shared AND coalesce(o.edited_at, o.created_at) > e.seen)
        + (SELECT count(*) FROM public.school_classes c, e
            WHERE e.status = 'ACTIVE' AND c.division_id = e.division_id
              AND public.school_in_roster(e.id, c.division_id, c.class_date)
              AND ((c.activity_shared AND c.activity_at > e.seen)
                   OR (c.status = 'SUSPENDED' AND c.created_at > e.seen AND c.class_date >= public.ar_date(now())))))::int;
$$;
REVOKE ALL ON FUNCTION public.school_enrollment_news(uuid) FROM PUBLIC, anon, authenticated;

-- Al abrir el seguimiento de una inscripción, solo esa queda vista
CREATE OR REPLACE FUNCTION public.mark_school_feed_seen(p_enrollment uuid)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  INSERT INTO public.school_enrollment_seen (user_id, enrollment_id, seen_at)
  SELECT auth.uid(), e.id, now()
    FROM public.school_enrollments e JOIN public.students st ON st.id = e.student_id
   WHERE e.id = p_enrollment AND st.guardian_id = auth.uid()
  ON CONFLICT (user_id, enrollment_id) DO UPDATE SET seen_at = now();
$$;
REVOKE ALL ON FUNCTION public.mark_school_feed_seen(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mark_school_feed_seen(uuid) TO authenticated;

-- Versión anterior (sin parámetro), por si hay una pantalla vieja abierta: marca todos los hijos
CREATE OR REPLACE FUNCTION public.mark_school_feed_seen()
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  INSERT INTO public.school_enrollment_seen (user_id, enrollment_id, seen_at)
  SELECT auth.uid(), e.id, now()
    FROM public.school_enrollments e JOIN public.students st ON st.id = e.student_id
   WHERE st.guardian_id = auth.uid()
  ON CONFLICT (user_id, enrollment_id) DO UPDATE SET seen_at = now();
$$;

-- Alertas del adulto: las novedades son la suma de las de cada inscripción
CREATE OR REPLACE FUNCTION public.my_school_alerts()
RETURNS json LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_fees record; v_news int;
BEGIN
  SELECT count(*) FILTER (WHERE f.status = 'PENDING') AS due, count(*) FILTER (WHERE f.status = 'OVERDUE') AS overdue,
         coalesce(sum(f.total_amount), 0) AS total
    INTO v_fees
    FROM public.school_fees f
    JOIN public.school_enrollments e ON e.id = f.enrollment_id
    JOIN public.students st ON st.id = e.student_id
   WHERE st.guardian_id = auth.uid() AND f.status IN ('PENDING', 'OVERDUE');
  SELECT coalesce(sum(public.school_enrollment_news(e.id)), 0)::int INTO v_news
    FROM public.school_enrollments e JOIN public.students st ON st.id = e.student_id
   WHERE st.guardian_id = auth.uid();
  RETURN json_build_object('due', v_fees.due, 'overdue', v_fees.overdue, 'total', v_fees.total, 'news', v_news);
END;
$$;

-- my_students: `news` en cada inscripción
DO $$
DECLARE v_def text; v_new text;
BEGIN
  SELECT pg_get_functiondef(p.oid) INTO v_def
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname = 'public' AND p.proname = 'my_students';
  v_new := replace(v_def, '''enrollmentId'', e.id,', '''enrollmentId'', e.id, ''news'', public.school_enrollment_news(e.id),');
  IF v_new = v_def THEN RAISE EXCEPTION 'No se pudo parchear my_students'; END IF;
  EXECUTE v_new;
END $$;

NOTIFY pgrst, 'reload schema';
