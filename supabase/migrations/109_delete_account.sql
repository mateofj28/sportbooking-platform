-- ============================================================
-- 109 · Eliminar mi cuenta
--
-- Las reservas, los movimientos de créditos y las cuotas son registros de dinero y no se borran (FK RESTRICT).
-- Por eso "eliminar la cuenta" ANONIMIZA los datos personales y desactiva el acceso; el historial queda sin nombre.
--   - account_deletion_blockers(user): lo que impide eliminar hoy (reservas próximas, escuelas, cuotas, rol).
--   - account_deletion_status(): lo que ve la pantalla (bloqueos y créditos que se pierden).
--   - anonymize_account(user): solo service_role (la llama la Edge Function delete-account, que antes
--     verifica la contraseña y después bloquea el acceso en Auth).
-- Solo los clientes pueden eliminarse solos; administradores y entrenadores piden la baja a la administración.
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
REVOKE ALL ON FUNCTION public.account_deletion_blockers(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.account_deletion_status()
RETURNS json LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_b text[]; v_me uuid := auth.uid();
BEGIN
  IF v_me IS NULL THEN RAISE EXCEPTION 'No autorizado' USING ERRCODE = '42501'; END IF;
  v_b := public.account_deletion_blockers(v_me);
  RETURN json_build_object(
    'canDelete', cardinality(v_b) = 0,
    'blockers', to_json(v_b),
    'balance', coalesce((SELECT balance FROM public.wallets WHERE user_id = v_me), 0));
END;
$$;
REVOKE ALL ON FUNCTION public.account_deletion_status() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.account_deletion_status() TO authenticated;

-- Anonimiza los datos personales y desactiva el perfil. Idempotente: si ya está anonimizada, no falla.
CREATE OR REPLACE FUNCTION public.anonymize_account(p_user uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_b text[]; v_active boolean;
BEGIN
  SELECT is_active INTO v_active FROM public.profiles WHERE id = p_user;
  IF v_active IS NULL THEN RAISE EXCEPTION 'No encontramos tu cuenta' USING ERRCODE = 'P0002'; END IF;
  IF v_active = false THEN RETURN; END IF;   -- ya anonimizada (reintento)

  v_b := public.account_deletion_blockers(p_user);
  IF cardinality(v_b) > 0 THEN
    RAISE EXCEPTION '%', v_b[1] USING ERRCODE = 'P0001';
  END IF;

  UPDATE public.profiles
     SET first_name = 'Cuenta', last_name = 'eliminada', phone = NULL, dni = NULL, avatar_url = NULL, province = NULL,
         email = 'eliminada-' || substr(replace(p_user::text, '-', ''), 1, 12) || '@deleted.invalid',
         is_active = false, updated_at = now()
   WHERE id = p_user;

  -- Hijos cargados: sin nombre, DNI ni contacto de emergencia (ya no tienen inscripciones activas)
  UPDATE public.students
     SET first_name = 'Alumno', last_name = 'eliminado',
         dni = lpad((('x' || substr(md5(id::text), 1, 12))::bit(48)::bigint % 1000000000000)::text, 12, '0'),
         emergency_name = 'Eliminado', emergency_phone = '000000', updated_at = now()
   WHERE guardian_id = p_user;

  DELETE FROM public.school_email_queue WHERE to_user = p_user;
END;
$$;
REVOKE ALL ON FUNCTION public.anonymize_account(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.anonymize_account(uuid) TO service_role;

NOTIFY pgrst, 'reload schema';
