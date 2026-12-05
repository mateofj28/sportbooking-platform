-- ============================================================
-- 089 · Escuelas de fútbol — Etapa 3: cuotas mensuales
-- Spec: .kiro/specs/escuela-futbol (F12, F14, F15, F17, F24; Req. 7, 9)
--
-- Cada mes (hora AR), por cada alumno activo:
--   día 1      -> se genera la cuota (cuota vigente de su división + comisión vigente de la escuela), vence el 10
--   días 1–10  -> cobro automático si el padre lo eligió (se reintenta cada corrida si no le alcanza el saldo)
--   día 8      -> recordatorio de cuota por vencer
--   día 11     -> sin pagar: VENCIDA. El alumno sigue, marcado "No está al día"; se puede pagar igual.
-- Una sola función diaria (school_fees_daily), idempotente: pg_cron la corre cada hora.
-- Pago manual: school_pay_fee (solo el adulto responsable, con expected_total). Sin devolución.
-- ============================================================

-- 1. Columnas y avisos nuevos
ALTER TABLE public.school_fees ADD COLUMN IF NOT EXISTS reminded_at timestamptz;
ALTER TABLE public.school_fees ADD COLUMN IF NOT EXISTS overdue_notified_at timestamptz;
ALTER TABLE public.school_email_queue DROP CONSTRAINT IF EXISTS school_email_queue_kind_check;
ALTER TABLE public.school_email_queue ADD CONSTRAINT school_email_queue_kind_check CHECK (kind IN (
  'APPLICATION_NEW', 'APPLICATION_APPROVED', 'APPLICATION_REJECTED', 'APPROVAL_NEEDS_CREDITS',
  'FEE_GENERATED', 'FEE_DUE_SOON', 'FEE_OVERDUE', 'FEE_PAID'
));

-- Datos de una cuota para los emails
CREATE OR REPLACE FUNCTION public.school_fee_email_data(p_fee uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object('school', s.name, 'student', btrim(st.first_name || ' ' || st.last_name),
           'period', f.period, 'total', f.total_amount, 'dueDate', f.due_date, 'autoPay', e.auto_pay)
    FROM public.school_fees f
    JOIN public.school_enrollments e ON e.id = f.enrollment_id
    JOIN public.students st ON st.id = e.student_id
    JOIN public.schools s ON s.id = f.school_id
   WHERE f.id = p_fee;
$$;

-- 2. Cobrar una cuota (interna): débito al padre, cuota pagada y crédito a la escuela, en una transacción
CREATE OR REPLACE FUNCTION public.school_fee_do_pay(p_fee uuid, p_by uuid)
RETURNS bigint LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE f record; v_guard uuid; v_label text;
BEGIN
  SELECT * INTO f FROM public.school_fees WHERE id = p_fee FOR UPDATE;
  IF NOT FOUND OR f.status NOT IN ('PENDING', 'OVERDUE') THEN RETURN 0; END IF;
  SELECT st.guardian_id INTO v_guard FROM public.school_enrollments e JOIN public.students st ON st.id = e.student_id
   WHERE e.id = f.enrollment_id;
  v_label := public.school_enrollment_label(f.enrollment_id);
  PERFORM public.wallet_apply_school(v_guard, 'SCHOOL_FEE_PAYMENT', -f.total_amount, NULL, p_fee,
    'Cuota ' || to_char(f.period, 'MM/YYYY') || ' — ' || v_label, p_by);
  UPDATE public.school_fees SET status = 'PAID', paid_at = now() WHERE id = p_fee;
  INSERT INTO public.school_ledger (school_id, kind, amount, commission, school_fee_id, detail)
  VALUES (f.school_id, 'FEE_CREDIT', f.base_amount, f.commission_amount, p_fee,
          left('Cuota ' || to_char(f.period, 'MM/YYYY') || ' — ' || v_label, 300));
  RETURN f.total_amount;
END;
$$;

-- 3. Pago manual (Req. 7.2): solo el adulto responsable, con lo que vio en pantalla (WL002 si cambió)
CREATE OR REPLACE FUNCTION public.school_pay_fee(p_fee uuid, p_expected bigint)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE f record; v_paid bigint;
BEGIN
  SELECT sf.* INTO f FROM public.school_fees sf
    JOIN public.school_enrollments e ON e.id = sf.enrollment_id
    JOIN public.students st ON st.id = e.student_id
   WHERE sf.id = p_fee AND st.guardian_id = auth.uid()
   FOR UPDATE OF sf;
  IF NOT FOUND THEN RAISE EXCEPTION 'Cuota no encontrada' USING ERRCODE = 'WL005'; END IF;
  IF f.status = 'PAID' THEN RETURN json_build_object('paid', true, 'already', true, 'total', f.total_amount); END IF;
  IF f.status = 'VOID' THEN RAISE EXCEPTION 'Esta cuota se anuló (el alumno se dio de baja)' USING ERRCODE = 'WL004'; END IF;
  IF p_expected IS NOT NULL AND p_expected <> f.total_amount THEN
    RAISE EXCEPTION 'El monto de esta cuota es % créditos. Revisalo antes de pagar.', public.fmt_points(f.total_amount)
      USING ERRCODE = 'WL002', DETAIL = json_build_object('total', f.total_amount)::text;
  END IF;
  v_paid := public.school_fee_do_pay(p_fee, auth.uid());
  RETURN json_build_object('paid', true, 'already', false, 'total', v_paid);
END;
$$;

-- Cobro automático (F14): lo elige el padre por inscripción
CREATE OR REPLACE FUNCTION public.school_set_auto_pay(p_enrollment uuid, p_auto boolean)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE public.school_enrollments e SET auto_pay = coalesce(p_auto, false)
    FROM public.students st
   WHERE e.id = p_enrollment AND st.id = e.student_id AND st.guardian_id = auth.uid() AND e.status = 'ACTIVE';
  IF NOT FOUND THEN RAISE EXCEPTION 'Inscripción no encontrada' USING ERRCODE = 'SC003'; END IF;
  RETURN json_build_object('autoPay', coalesce(p_auto, false));
END;
$$;

-- 4. Corrida diaria (idempotente; pg_cron cada hora)
CREATE OR REPLACE FUNCTION public.school_fees_daily()
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_today  date := public.ar_date(now());
  v_period date := date_trunc('month', public.ar_date(now()))::date;
  v_due    date := (date_trunc('month', public.ar_date(now())) + interval '9 days')::date;
  v_new int := 0; v_auto int := 0; v_soon int := 0; v_over int := 0;
  r record;
BEGIN
  -- a) Cuota del mes para cada alumno activo que no la tenga (precio vigente)
  FOR r IN
    INSERT INTO public.school_fees (enrollment_id, school_id, division_id, period, base_amount, commission_amount, total_amount, due_date)
    SELECT e.id, e.school_id, d.id, v_period, d.monthly_fee, round(d.monthly_fee * s.commission_percent / 100)::bigint,
           d.monthly_fee + round(d.monthly_fee * s.commission_percent / 100)::bigint, v_due
      FROM public.school_enrollments e
      JOIN public.school_divisions d ON d.id = e.division_id
      JOIN public.schools s ON s.id = e.school_id
     WHERE e.status = 'ACTIVE'
    -- Quien se aprobó este mes ya tiene su primera cuota de este período
    ON CONFLICT (enrollment_id, period) DO NOTHING
    RETURNING id, enrollment_id
  LOOP
    v_new := v_new + 1;
    INSERT INTO public.school_email_queue (kind, to_user, data)
    SELECT 'FEE_GENERATED', st.guardian_id, public.school_fee_email_data(r.id)
      FROM public.school_enrollments e JOIN public.students st ON st.id = e.student_id WHERE e.id = r.enrollment_id;
  END LOOP;

  -- b) Cobro automático del 1 al 10: solo si alcanza el saldo; si no, se reintenta en la próxima corrida
  FOR r IN
    SELECT f.id, f.total_amount, st.guardian_id
      FROM public.school_fees f
      JOIN public.school_enrollments e ON e.id = f.enrollment_id AND e.status = 'ACTIVE' AND e.auto_pay
      JOIN public.students st ON st.id = e.student_id
     WHERE f.status = 'PENDING' AND f.period = v_period AND v_today <= f.due_date
       AND (SELECT balance FROM public.wallets w WHERE w.user_id = st.guardian_id) >= f.total_amount
     FOR UPDATE OF f SKIP LOCKED
  LOOP
    BEGIN
      PERFORM public.school_fee_do_pay(r.id, NULL);
      v_auto := v_auto + 1;
      INSERT INTO public.school_email_queue (kind, to_user, data) VALUES ('FEE_PAID', r.guardian_id, public.school_fee_email_data(r.id));
    EXCEPTION WHEN SQLSTATE 'WL001' THEN
      NULL;   -- el saldo cambió en el medio: se reintenta en la próxima corrida
    END;
  END LOOP;

  -- c) Recordatorio dos días antes de vencer (día 8), una vez
  FOR r IN
    UPDATE public.school_fees f SET reminded_at = now()
     WHERE f.status = 'PENDING' AND f.reminded_at IS NULL AND f.due_date - v_today BETWEEN 0 AND 2
    RETURNING f.id, f.enrollment_id
  LOOP
    v_soon := v_soon + 1;
    INSERT INTO public.school_email_queue (kind, to_user, data)
    SELECT 'FEE_DUE_SOON', st.guardian_id, public.school_fee_email_data(r.id)
      FROM public.school_enrollments e JOIN public.students st ON st.id = e.student_id WHERE e.id = r.enrollment_id;
  END LOOP;

  -- d) Vencidas (desde el 11): el alumno sigue, "No está al día" (F15)
  FOR r IN
    UPDATE public.school_fees f SET status = 'OVERDUE', overdue_notified_at = now()
     WHERE f.status = 'PENDING' AND f.due_date < v_today
    RETURNING f.id, f.enrollment_id
  LOOP
    v_over := v_over + 1;
    INSERT INTO public.school_email_queue (kind, to_user, data)
    SELECT 'FEE_OVERDUE', st.guardian_id, public.school_fee_email_data(r.id)
      FROM public.school_enrollments e JOIN public.students st ON st.id = e.student_id WHERE e.id = r.enrollment_id;
  END LOOP;

  RETURN json_build_object('generated', v_new, 'autoPaid', v_auto, 'reminded', v_soon, 'overdue', v_over);
END;
$$;

-- 5. Padre: sus hijos (088) + si eligió cobro automático en cada inscripción
DO $$
DECLARE v_def text := pg_get_functiondef('public.my_students()'::regprocedure); v_new text;
BEGIN
  v_new := replace(v_def, '''holdAmount'', e.hold_amount,', '''holdAmount'', e.hold_amount, ''autoPay'', e.auto_pay,');
  IF v_new = v_def THEN RAISE EXCEPTION '089: no se encontró holdAmount en my_students'; END IF;
  EXECUTE v_new;
END $$;

-- Avisos en la app para el padre (F24): cuotas por pagar y vencidas (cartel + punto azul)
CREATE OR REPLACE FUNCTION public.my_school_alerts()
RETURNS json LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT json_build_object(
    'due',     count(*) FILTER (WHERE f.status = 'PENDING'),
    'overdue', count(*) FILTER (WHERE f.status = 'OVERDUE'),
    'total',   coalesce(sum(f.total_amount) FILTER (WHERE f.status IN ('PENDING', 'OVERDUE')), 0))
    FROM public.school_fees f
    JOIN public.school_enrollments e ON e.id = f.enrollment_id
    JOIN public.students st ON st.id = e.student_id
   WHERE st.guardian_id = auth.uid() AND f.status IN ('PENDING', 'OVERDUE');
$$;

-- 6. pg_cron: cada hora, en el minuto 5 (la función hace solo lo que corresponde a "hoy" en hora AR)
DO $$
BEGIN
  PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname = 'school-fees-daily';
  PERFORM cron.schedule('school-fees-daily', '5 * * * *', 'SELECT public.school_fees_daily()');
END $$;

-- 7. Permisos
REVOKE ALL ON FUNCTION public.school_fee_do_pay(uuid, uuid)   FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.school_fees_daily()             FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.school_fee_email_data(uuid)     FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.school_pay_fee(uuid, bigint)    FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.school_set_auto_pay(uuid, boolean) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.my_school_alerts()              FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.school_pay_fee(uuid, bigint)    TO authenticated;
GRANT EXECUTE ON FUNCTION public.school_set_auto_pay(uuid, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.my_school_alerts()              TO authenticated;

NOTIFY pgrst, 'reload schema';
