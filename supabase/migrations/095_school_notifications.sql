-- ============================================================
-- 095 · Escuelas: notificaciones para los administradores de la escuela y conteo de postulaciones
-- Antes la escuela solo recibía emails (F24). Ahora:
--   - notifications.school_id / school_only: avisos de una escuela. Los ven sus administradores
--     (no los profesores). El admin general no ve los school_only (no son de su gestión).
--   - Postulación nueva (o en lista de espera) -> aviso SCHOOL_APPLICATION a la escuela.
--   - my_schools() devuelve pendingApplications (postulaciones por resolver) para el contador del menú.
-- ============================================================

ALTER TABLE public.notifications ADD COLUMN IF NOT EXISTS school_id uuid REFERENCES public.schools(id) ON DELETE CASCADE;
ALTER TABLE public.notifications ADD COLUMN IF NOT EXISTS school_only boolean NOT NULL DEFAULT false;
CREATE INDEX IF NOT EXISTS idx_notifications_school_created ON public.notifications(school_id, created_at DESC) WHERE school_id IS NOT NULL;

DROP POLICY IF EXISTS "notifications_select_admin" ON public.notifications;
CREATE POLICY "notifications_select_admin" ON public.notifications
  FOR SELECT USING (public.is_admin() AND NOT trainer_only AND NOT school_only);
DROP POLICY IF EXISTS "notifications_select_school" ON public.notifications;
CREATE POLICY "notifications_select_school" ON public.notifications
  FOR SELECT USING (school_id IS NOT NULL AND public.my_school_kind(school_id) = 'ADMIN');

-- Postulación nueva -> aviso a los administradores de la escuela
CREATE OR REPLACE FUNCTION public.notify_school_application()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_student text; v_division text;
BEGIN
  IF NEW.status NOT IN ('PENDING', 'WAITLIST') THEN RETURN NULL; END IF;
  SELECT btrim(first_name || ' ' || last_name) INTO v_student FROM public.students WHERE id = NEW.student_id;
  SELECT name INTO v_division FROM public.school_divisions WHERE id = coalesce(NEW.requested_division_id, NEW.division_id);
  INSERT INTO public.notifications (type, title, body, venue_id, admin_only, school_id, school_only, data)
  VALUES ('SCHOOL_APPLICATION',
          left('Postulación nueva: ' || coalesce(v_student, 'alumno'), 200),
          left(coalesce(v_student, 'Un alumno') || ' pide ' || coalesce(v_division, 'una división')
               || CASE WHEN NEW.status = 'WAITLIST' THEN ' (división llena: quedó en lista de espera).' ELSE '.' END
               || ' Aprobala o rechazala en Postulaciones.', 500),
          NULL, false, NEW.school_id, true,
          jsonb_build_object('schoolId', NEW.school_id, 'enrollmentId', NEW.id, 'waitlist', NEW.status = 'WAITLIST'));
  RETURN NULL;
END;
$$;
DROP TRIGGER IF EXISTS notify_school_application ON public.school_enrollments;
CREATE TRIGGER notify_school_application AFTER INSERT ON public.school_enrollments
  FOR EACH ROW EXECUTE FUNCTION public.notify_school_application();
REVOKE ALL ON FUNCTION public.notify_school_application() FROM PUBLIC, anon, authenticated;

-- Las postulaciones que ya estaban esperando también avisan (una vez)
INSERT INTO public.notifications (type, title, body, venue_id, admin_only, school_id, school_only, data, created_at)
SELECT 'SCHOOL_APPLICATION',
       left('Postulación nueva: ' || btrim(st.first_name || ' ' || st.last_name), 200),
       left(btrim(st.first_name || ' ' || st.last_name) || ' pide ' || coalesce(d.name, 'una división')
            || CASE WHEN e.status = 'WAITLIST' THEN ' (división llena: quedó en lista de espera).' ELSE '.' END
            || ' Aprobala o rechazala en Postulaciones.', 500),
       NULL, false, e.school_id, true,
       jsonb_build_object('schoolId', e.school_id, 'enrollmentId', e.id, 'waitlist', e.status = 'WAITLIST'),
       e.requested_at
  FROM public.school_enrollments e
  JOIN public.students st ON st.id = e.student_id
  LEFT JOIN public.school_divisions d ON d.id = coalesce(e.requested_division_id, e.division_id)
 WHERE e.status IN ('PENDING', 'WAITLIST')
   AND NOT EXISTS (SELECT 1 FROM public.notifications n
                    WHERE n.type = 'SCHOOL_APPLICATION' AND n.data ->> 'enrollmentId' = e.id::text);

-- Mis escuelas + postulaciones por resolver (solo para quien la administra)
CREATE OR REPLACE FUNCTION public.my_schools()
RETURNS json LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(json_agg(json_build_object('schoolId', s.id, 'name', s.name, 'logoUrl', s.logo_url,
           'status', s.status, 'kind', m.kind,
           'pendingApplications', CASE WHEN m.kind = 'ADMIN' THEN
             (SELECT count(*) FROM public.school_enrollments e
               WHERE e.school_id = s.id AND e.status IN ('PENDING', 'WAITLIST')) ELSE 0 END) ORDER BY s.name), '[]'::json)
    FROM public.school_members m JOIN public.schools s ON s.id = m.school_id
   WHERE m.user_id = auth.uid();
$$;

NOTIFY pgrst, 'reload schema';
