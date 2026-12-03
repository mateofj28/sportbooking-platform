-- ============================================================
-- 079 · Búsqueda de entrenadores: cantidad de alumnos que tuvo cada uno
--
-- "Alumno" = la misma definición que la lista de Alumnos del entrenador (076): persona distinta con
-- al menos una clase de ese entrenador pagada, no cancelada y ya terminada. Solo es un número: no
-- expone quiénes son. Se ajusta la función actual sobre su texto (si no se encuentra, falla entera).
-- ============================================================

DO $$
DECLARE
  v_def text := pg_get_functiondef('public.search_trainers(uuid, int, bigint, bigint, int, int)'::regprocedure);
  v_new text;
BEGIN
  v_new := replace(v_def,
    '''days'', coalesce((SELECT json_agg(DISTINCT s.day_of_week)',
    '''students'', (SELECT count(DISTINCT cb.user_id)
                    FROM public.class_bookings cb
                    JOIN public.trainer_classes c ON c.id = cb.class_id
                   WHERE c.trainer_id = x.user_id AND cb.user_id <> x.user_id
                     AND cb.payment_status = ''PAID'' AND cb.status <> ''CANCELLED''
                     AND c.status <> ''CANCELLED'' AND c.end_datetime <= now()),
                 ''days'', coalesce((SELECT json_agg(DISTINCT s.day_of_week)');
  IF v_new = v_def THEN
    RAISE EXCEPTION '079: no se encontró ''days'' en search_trainers';
  END IF;
  EXECUTE v_new;
END;
$$;

NOTIFY pgrst, 'reload schema';
