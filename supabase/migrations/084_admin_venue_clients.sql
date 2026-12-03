-- ============================================================
-- 084 · Admin general: clientes que usaron un complejo
--
-- Cliente del complejo = persona con al menos un turno en una de sus canchas pagado, no cancelado
-- y ya terminado (lo usó). Solo el admin general (la pantalla Complejos es suya): nombre, email,
-- teléfono, turnos jugados, primer y último turno y lo que pagó en esos turnos (con comisión).
-- Búsqueda por nombre o email, paginada.
-- ============================================================

CREATE OR REPLACE FUNCTION public.admin_venue_clients(
  p_venue uuid, p_search text DEFAULT NULL, p_page int DEFAULT 1, p_size int DEFAULT 20
)
RETURNS json LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_search text := lower(btrim(coalesce(p_search, '')));
  v_size   int  := least(greatest(coalesce(p_size, 20), 1), 100);
  v_page   int  := greatest(coalesce(p_page, 1), 1);
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'No autorizado' USING ERRCODE = 'WL003';
  END IF;
  RETURN (
    WITH d AS (
      SELECT b.user_id, count(*)::int AS n, min(b.start_datetime) AS first_at, max(b.start_datetime) AS last_at,
             sum(b.total_price) AS paid
        FROM public.bookings b
        JOIN public.facilities f ON f.id = b.facility_id
       WHERE f.venue_id = p_venue
         AND b.payment_status = 'PAID' AND b.status <> 'CANCELLED' AND b.end_datetime <= now()
       GROUP BY b.user_id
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
                 'clientId', x.id, 'firstName', x.first_name, 'lastName', x.last_name, 'avatarUrl', x.avatar_url,
                 'email', x.email, 'phone', x.phone, 'bookings', x.n,
                 'firstAt', x.first_at, 'lastAt', x.last_at, 'paid', x.paid)
               ORDER BY x.last_at DESC, x.id)
          FROM (SELECT * FROM f ORDER BY last_at DESC, id LIMIT v_size OFFSET (v_page - 1) * v_size) x
      ), '[]'::json)
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_venue_clients(uuid, text, int, int) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_venue_clients(uuid, text, int, int) TO authenticated;

NOTIFY pgrst, 'reload schema';
