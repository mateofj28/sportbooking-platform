-- ============================================================
-- 110 · Corrección de account_deletion_blockers (109): armaba mal la lista de bloqueos (text[] con literales).
-- ============================================================

CREATE OR REPLACE FUNCTION public.account_deletion_blockers(p_user uuid)
RETURNS text[] LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_role text;
  v_out  text[] := '{}';
  n      int;
BEGIN
  SELECT role::text INTO v_role FROM public.profiles WHERE id = p_user;
  IF v_role IS NULL THEN RETURN ARRAY['No encontramos tu cuenta']; END IF;
  IF v_role <> 'CLIENT' THEN
    RETURN ARRAY['Tu cuenta es de administración o de entrenador: pedí la baja a la administración'];
  END IF;

  IF EXISTS (SELECT 1 FROM public.school_members WHERE user_id = p_user) THEN
    v_out := array_append(v_out, 'Sos parte del equipo de una escuela de fútbol: pedile a la escuela que te quite primero'::text);
  END IF;

  SELECT count(*) INTO n FROM public.bookings b
   WHERE b.user_id = p_user AND b.status = 'CONFIRMED' AND b.end_datetime > now();
  IF n > 0 THEN
    v_out := array_append(v_out, format('Tenés %s reserva%s de cancha próxima%s: cancelalas o esperá a que terminen', n, CASE WHEN n = 1 THEN '' ELSE 's' END, CASE WHEN n = 1 THEN '' ELSE 's' END));
  END IF;

  SELECT count(*) INTO n FROM public.class_bookings cb JOIN public.trainer_classes c ON c.id = cb.class_id
   WHERE cb.user_id = p_user AND cb.status = 'CONFIRMED' AND c.status <> 'CANCELLED' AND c.end_datetime > now();
  IF n > 0 THEN
    v_out := array_append(v_out, format('Tenés %s clase%s con entrenadores próxima%s: cancelalas o esperá a que terminen', n, CASE WHEN n = 1 THEN '' ELSE 's' END, CASE WHEN n = 1 THEN '' ELSE 's' END));
  END IF;

  SELECT count(*) INTO n FROM public.school_enrollments e JOIN public.students st ON st.id = e.student_id
   WHERE st.guardian_id = p_user AND e.status IN ('PENDING', 'WAITLIST', 'ACTIVE');
  IF n > 0 THEN
    v_out := array_append(v_out, 'Tenés hijos postulados o inscriptos en una escuela: retirá la postulación o dalos de baja primero'::text);
  END IF;

  SELECT count(*) INTO n FROM public.school_fees f
    JOIN public.school_enrollments e ON e.id = f.enrollment_id JOIN public.students st ON st.id = e.student_id
   WHERE st.guardian_id = p_user AND f.status IN ('PENDING', 'OVERDUE');
  IF n > 0 THEN
    v_out := array_append(v_out, 'Tenés cuotas de escuela por pagar o vencidas'::text);
  END IF;

  RETURN v_out;
END;
$$;
NOTIFY pgrst, 'reload schema';
