-- ============================================================
-- 085 · Días con horarios libres de un entrenador (para la reserva sin calendario)
--
-- Devuelve en una sola llamada los días (hora AR) de hoy a 31 días adelante que tienen al menos un
-- horario libre para ese deporte y duración, con cuántos horarios quedan. Usa class_options, así que
-- valen las mismas reglas que al reservar: desde 24 h y hasta 30 días, sin bloqueos, sin clases
-- llenas y sin contar las que el usuario ya reservó. Las horas de cada día se siguen pidiendo con
-- trainer_availability.
-- ============================================================

CREATE OR REPLACE FUNCTION public.trainer_available_days(p_trainer uuid, p_sport uuid, p_minutes integer)
RETURNS json LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_today date := public.ar_date(now());
BEGIN
  RETURN coalesce((
    SELECT json_agg(json_build_object('date', d.day, 'slots', d.n) ORDER BY d.day)
      FROM (
        SELECT g.day::date AS day,
               (SELECT count(*) FROM public.class_options(p_trainer, g.day::date, p_sport, p_minutes, auth.uid()) o
                 WHERE NOT o.already)::int AS n
          FROM generate_series(v_today, v_today + 31, interval '1 day') g(day)
      ) d
     WHERE d.n > 0
  ), '[]'::json);
END;
$$;

REVOKE ALL ON FUNCTION public.trainer_available_days(uuid, uuid, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.trainer_available_days(uuid, uuid, integer) TO anon, authenticated;

NOTIFY pgrst, 'reload schema';
