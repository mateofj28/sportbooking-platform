-- ============================================================
-- 096 · Escuelas: el contador de postulaciones cuenta las NUEVAS (no vistas)
-- Antes (095) contaba todas las por resolver y no bajaba al entrar a la pestaña. Ahora:
--   - school_applications_seen: última vez que cada administrador abrió "Postulaciones" de esa escuela.
--   - Nueva = esperando aprobación o en lista de espera, llegada después de esa última vez.
--   - mark_school_applications_seen(p_school): la llama la pestaña al abrirse; además marca como
--     leídos los avisos SCHOOL_APPLICATION de esa escuela (la campana queda igual que el contador).
-- ============================================================

CREATE TABLE IF NOT EXISTS public.school_applications_seen (
  user_id   uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  seen_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, school_id)
);
ALTER TABLE public.school_applications_seen ENABLE ROW LEVEL SECURITY;   -- sin políticas: solo por funciones

CREATE OR REPLACE FUNCTION public.mark_school_applications_seen(p_school uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF public.my_school_kind(p_school) IS DISTINCT FROM 'ADMIN' THEN RETURN; END IF;
  INSERT INTO public.school_applications_seen (user_id, school_id, seen_at) VALUES (auth.uid(), p_school, now())
  ON CONFLICT (user_id, school_id) DO UPDATE SET seen_at = now();
  INSERT INTO public.notification_reads (notification_id, user_id)
  SELECT n.id, auth.uid() FROM public.notifications n
   WHERE n.type = 'SCHOOL_APPLICATION' AND n.school_id = p_school
  ON CONFLICT DO NOTHING;
END;
$$;

CREATE OR REPLACE FUNCTION public.my_schools()
RETURNS json LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(json_agg(json_build_object('schoolId', s.id, 'name', s.name, 'logoUrl', s.logo_url,
           'status', s.status, 'kind', m.kind,
           'pendingApplications', CASE WHEN m.kind = 'ADMIN' THEN
             (SELECT count(*) FROM public.school_enrollments e
               WHERE e.school_id = s.id AND e.status IN ('PENDING', 'WAITLIST')
                 AND e.requested_at > coalesce((SELECT v.seen_at FROM public.school_applications_seen v
                                                 WHERE v.user_id = auth.uid() AND v.school_id = s.id), '-infinity'::timestamptz))
             ELSE 0 END) ORDER BY s.name), '[]'::json)
    FROM public.school_members m JOIN public.schools s ON s.id = m.school_id
   WHERE m.user_id = auth.uid();
$$;

REVOKE ALL ON FUNCTION public.mark_school_applications_seen(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mark_school_applications_seen(uuid) TO authenticated;

NOTIFY pgrst, 'reload schema';
