-- ============================================================
-- 100 · Entrenadores: filtro "¿Dónde querés entrenar?" (municipio) en lugar del precio por hora
-- search_trainers deja de recibir p_min / p_max y recibe p_locality (código del catálogo
-- ar_localities, ej. "mun-060028"). Un entrenador aparece si tiene alguna franja activa, con un
-- deporte que admite clases, en un complejo registrado de ese municipio (trainer_slots.venue_id ->
-- venues.locality_code). Las franjas con un lugar escrito a mano no tienen municipio: no entran en
-- el filtro. El precio "Desde" y los días se calculan con las franjas de ese municipio.
-- ============================================================

DROP FUNCTION IF EXISTS public.search_trainers(uuid, int, bigint, bigint, int, int);

CREATE OR REPLACE FUNCTION public.search_trainers(
  p_sport uuid DEFAULT NULL, p_dow int DEFAULT NULL, p_locality text DEFAULT NULL,
  p_page int DEFAULT 1, p_size int DEFAULT 12
)
RETURNS json LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_size int := least(greatest(coalesce(p_size, 12), 1), 50);
  v_page int := greatest(coalesce(p_page, 1), 1);
  v_loc  text := NULLIF(btrim(coalesce(p_locality, '')), '');
BEGIN
  IF p_dow IS NOT NULL AND p_dow NOT BETWEEN 0 AND 6 THEN
    RAISE EXCEPTION 'Día inválido' USING ERRCODE = 'TR002';
  END IF;
  IF v_loc IS NOT NULL AND v_loc !~ '^(mun|dep)-[0-9]+$' THEN
    RAISE EXCEPTION 'Municipio inválido' USING ERRCODE = 'TR002';
  END IF;
  RETURN (
    WITH slots AS (
      -- Franjas que cumplen los filtros de deporte, día y municipio
      SELECT s.* FROM public.trainer_slots s
       WHERE s.is_active
         AND (p_dow IS NULL OR s.day_of_week = p_dow)
         AND (v_loc IS NULL OR EXISTS (SELECT 1 FROM public.venues v WHERE v.id = s.venue_id AND v.locality_code = v_loc))
         AND EXISTS (SELECT 1 FROM public.trainer_slot_sports ss JOIN public.sports sp ON sp.id = ss.sport_id
                      WHERE ss.slot_id = s.id AND sp.is_active AND sp.classes_enabled
                        AND (p_sport IS NULL OR sp.id = p_sport))
    ),
    prices AS (
      SELECT s.trainer_id, x.price
        FROM slots s
        CROSS JOIN LATERAL (
          SELECT public.trainer_final_rate(s.rate_individual, s.commission_percent) AS price
          UNION ALL
          SELECT public.trainer_final_rate(s.rate_group, s.commission_percent)
           WHERE s.rate_group IS NOT NULL AND s.max_students > 1
        ) x
    ),
    f AS (
      SELECT t.user_id, p.first_name, p.last_name, p.avatar_url, t.bio, t.published_at, min(pr.price) AS min_price
        FROM public.trainers t
        JOIN public.profiles p ON p.id = t.user_id
        JOIN prices pr ON pr.trainer_id = t.user_id
       WHERE t.status = 'PUBLISHED' AND p.role = 'TRAINER' AND p.is_active
       GROUP BY t.user_id, p.first_name, p.last_name, p.avatar_url, t.bio, t.published_at
    )
    SELECT json_build_object(
      'total', (SELECT count(*) FROM f),
      'items', coalesce((
        SELECT json_agg(json_build_object(
                 'trainerId', x.user_id, 'firstName', x.first_name, 'lastName', x.last_name,
                 'avatarUrl', x.avatar_url, 'bio', x.bio, 'minPrice', x.min_price,
                 'sports', coalesce((SELECT json_agg(sp.name ORDER BY sp.name) FROM public.trainer_sports ts
                                       JOIN public.sports sp ON sp.id = ts.sport_id
                                      WHERE ts.trainer_id = x.user_id AND sp.is_active AND sp.classes_enabled), '[]'::json),
                 'students', (SELECT count(DISTINCT cb.user_id)
                    FROM public.class_bookings cb
                    JOIN public.trainer_classes c ON c.id = cb.class_id
                   WHERE c.trainer_id = x.user_id AND cb.user_id <> x.user_id
                     AND cb.payment_status = 'PAID' AND cb.status <> 'CANCELLED'
                     AND c.status <> 'CANCELLED' AND c.end_datetime <= now()),
                 -- Días en que da clases (en ese municipio, si se filtró)
                 'days', coalesce((SELECT json_agg(DISTINCT s.day_of_week) FROM public.trainer_slots s
                                    WHERE s.trainer_id = x.user_id AND s.is_active
                                      AND (v_loc IS NULL OR EXISTS (SELECT 1 FROM public.venues v
                                                                     WHERE v.id = s.venue_id AND v.locality_code = v_loc))), '[]'::json))
               ORDER BY x.min_price, x.last_name, x.user_id)
          FROM (SELECT * FROM f ORDER BY min_price, last_name, user_id LIMIT v_size OFFSET (v_page - 1) * v_size) x
      ), '[]'::json)
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.search_trainers(uuid, int, text, int, int) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.search_trainers(uuid, int, text, int, int) TO anon, authenticated;

NOTIFY pgrst, 'reload schema';
