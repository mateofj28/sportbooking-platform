-- ============================================================
-- 083 · Admin general: alumnos de un entrenador
--
-- Lista de las personas que tuvo como alumnos (mismo criterio que 076/079/080: al menos una clase
-- pagada, no cancelada y ya terminada con él). Solo el admin general: ve nombre, email, teléfono,
-- clases completadas, primera y última clase y lo que pagó en esas clases (con comisión).
-- Búsqueda por nombre o email, paginada. El admin de sede no ve nada de entrenadores.
-- ============================================================

CREATE OR REPLACE FUNCTION public.admin_trainer_students(
  p_trainer uuid, p_search text DEFAULT NULL, p_page int DEFAULT 1, p_size int DEFAULT 20
)
RETURNS json LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_search text := lower(btrim(coalesce(p_search, '')));
  v_size   int  := least(greatest(coalesce(p_size, 20), 1), 100);
  v_page   int  := greatest(coalesce(p_page, 1), 1);
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'No autorizado' USING ERRCODE = 'TR001';
  END IF;
  RETURN (
    WITH d AS (
      SELECT cb.user_id, count(*)::int AS n, min(c.start_datetime) AS first_at, max(c.start_datetime) AS last_at,
             sum(cb.total_price) AS paid
        FROM public.class_bookings cb
        JOIN public.trainer_classes c ON c.id = cb.class_id
       WHERE c.trainer_id = p_trainer AND cb.user_id <> p_trainer
         AND cb.payment_status = 'PAID' AND cb.status <> 'CANCELLED'
         AND c.status <> 'CANCELLED' AND c.end_datetime <= now()
       GROUP BY cb.user_id
    ), f AS (
      SELECT p.id, p.first_name, p.last_name, p.avatar_url, p.email, p.phone, d.n, d.first_at, d.last_at, d.paid
        FROM d JOIN public.profiles p ON p.id = d.user_id
       WHERE v_search = ''
          OR position(v_search IN lower(coalesce(p.first_name, '') || ' ' || coalesce(p.last_name, ''))) > 0
          OR position(v_search IN lower(coalesce(p.email, ''))) > 0
    )
    SELECT json_build_object(
      'total', (SELECT count(*) FROM f),
      'items', coalesce((
        SELECT json_agg(json_build_object(
                 'studentId', x.id, 'firstName', x.first_name, 'lastName', x.last_name, 'avatarUrl', x.avatar_url,
                 'email', x.email, 'phone', x.phone, 'completedClasses', x.n,
                 'firstClassAt', x.first_at, 'lastClassAt', x.last_at, 'paid', x.paid)
               ORDER BY x.last_at DESC, x.id)
          FROM (SELECT * FROM f ORDER BY last_at DESC, id LIMIT v_size OFFSET (v_page - 1) * v_size) x
      ), '[]'::json)
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_trainer_students(uuid, text, int, int) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_trainer_students(uuid, text, int, int) TO authenticated;

NOTIFY pgrst, 'reload schema';
