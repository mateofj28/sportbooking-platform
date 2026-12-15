-- ============================================================
-- 097 · Escuelas: "miembros nuevos" se guarda en la base (antes en el navegador)
-- Igual que las postulaciones (096): el badge de la pestaña "Miembros" es el mismo en la
-- computadora y en el celular.
--   - school_members_seen: última vez que cada miembro abrió "Miembros" de esa escuela.
--   - Nuevo = miembro que se sumó después de esa vez (sin contarse a sí mismo). Si nunca la abrió,
--     cuenta desde que él mismo se sumó a la escuela.
--   - mark_school_members_seen(p_school): la llama la pestaña al abrirse.
--   - my_schools() devuelve newMembers.
-- ============================================================

CREATE TABLE IF NOT EXISTS public.school_members_seen (
  user_id   uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  seen_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, school_id)
);
ALTER TABLE public.school_members_seen ENABLE ROW LEVEL SECURITY;   -- sin políticas: solo por funciones

CREATE OR REPLACE FUNCTION public.mark_school_members_seen(p_school uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF public.my_school_kind(p_school) IS NULL THEN RETURN; END IF;   -- solo miembros de la escuela
  INSERT INTO public.school_members_seen (user_id, school_id, seen_at) VALUES (auth.uid(), p_school, now())
  ON CONFLICT (user_id, school_id) DO UPDATE SET seen_at = now();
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
             ELSE 0 END,
           'newMembers',
             (SELECT count(*) FROM public.school_members o
               WHERE o.school_id = s.id AND o.user_id <> auth.uid()
                 AND o.created_at > coalesce((SELECT v.seen_at FROM public.school_members_seen v
                                               WHERE v.user_id = auth.uid() AND v.school_id = s.id), m.created_at))
           ) ORDER BY s.name), '[]'::json)
    FROM public.school_members m JOIN public.schools s ON s.id = m.school_id
   WHERE m.user_id = auth.uid();
$$;

REVOKE ALL ON FUNCTION public.mark_school_members_seen(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mark_school_members_seen(uuid) TO authenticated;

NOTIFY pgrst, 'reload schema';
