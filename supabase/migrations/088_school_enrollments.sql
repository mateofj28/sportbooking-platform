-- ============================================================
-- 088 · Escuelas de fútbol — Etapa 2: alumnos, postulación, primera cuota, bajas
-- Spec: .kiro/specs/escuela-futbol (F6, F9–F13, F16, F17, F19, F20, F27, F29, F31, F32; Req. 5, 6, 8)
--
-- Dinero (todo en la misma transacción, nunca queda retenido sin postulación ni cobrado sin alumno):
--   postular  -> SCHOOL_HOLD (−) del mes completo (cuota + comisión) de la división propuesta
--   rechazar / retirar -> SCHOOL_HOLD_REFUND (+) de todo lo retenido
--   aprobar   -> la primera cuota (mes de aprobación, completo o proporcional) se paga con lo retenido:
--                sobra -> SCHOOL_HOLD_REFUND (+) de la diferencia; falta -> SCHOOL_FEE_PAYMENT (−)
--                de la diferencia (sin saldo no se aprueba en esa división, F32). A la escuela se le
--                acredita la cuota en school_ledger apenas se paga (F17).
-- Balances: los tres tipos cuentan como "gastado" y la cuota acreditada como "jugado"; la regla
-- recaudado = billeteras + gastado sigue cuadrando.
-- ============================================================

-- 1. Tipos
DO $$ BEGIN CREATE TYPE public.school_enrollment_status AS ENUM ('PENDING', 'WAITLIST', 'ACTIVE', 'REJECTED', 'WITHDRAWN', 'DROPPED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.school_fee_status AS ENUM ('PENDING', 'PAID', 'OVERDUE', 'VOID');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.school_ledger_kind AS ENUM ('FEE_CREDIT', 'SETTLEMENT');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 2. Alumnos (hijos del adulto responsable, F6 / F31)
CREATE TABLE IF NOT EXISTS public.students (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  guardian_id     uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  first_name      text NOT NULL CHECK (char_length(btrim(first_name)) BETWEEN 1 AND 60),
  last_name       text NOT NULL CHECK (char_length(btrim(last_name)) BETWEEN 1 AND 60),
  birth_date      date NOT NULL,
  dni             text NOT NULL UNIQUE CHECK (dni ~ '^[0-9]{6,15}$'),
  emergency_name  text NOT NULL CHECK (char_length(btrim(emergency_name)) BETWEEN 1 AND 120),
  emergency_phone text NOT NULL CHECK (char_length(btrim(emergency_phone)) BETWEEN 6 AND 30),
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_students_guardian ON public.students(guardian_id);

-- 3. Postulaciones e inscripciones
CREATE TABLE IF NOT EXISTS public.school_enrollments (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id             uuid NOT NULL REFERENCES public.schools(id) ON DELETE RESTRICT,
  student_id            uuid NOT NULL REFERENCES public.students(id) ON DELETE RESTRICT,
  requested_division_id uuid REFERENCES public.school_divisions(id) ON DELETE SET NULL,
  division_id           uuid REFERENCES public.school_divisions(id) ON DELETE RESTRICT,
  status                public.school_enrollment_status NOT NULL,
  answers               jsonb NOT NULL DEFAULT '{}'::jsonb,
  hold_amount           bigint NOT NULL DEFAULT 0 CHECK (hold_amount >= 0),
  auto_pay              boolean NOT NULL DEFAULT false,
  requested_at          timestamptz NOT NULL DEFAULT now(),
  decided_at            timestamptz,
  decided_by            uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  reject_reason         text CHECK (reject_reason IS NULL OR char_length(btrim(reject_reason)) BETWEEN 1 AND 300),
  ended_at              timestamptz,
  ended_by              uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_by            uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  CONSTRAINT school_enrollments_active_division CHECK (status <> 'ACTIVE' OR division_id IS NOT NULL)
);
-- Un vigente por alumno y escuela (6.3)
CREATE UNIQUE INDEX IF NOT EXISTS uq_school_enrollments_open ON public.school_enrollments(school_id, student_id)
  WHERE status IN ('PENDING', 'WAITLIST', 'ACTIVE');
CREATE INDEX IF NOT EXISTS idx_school_enrollments_school ON public.school_enrollments(school_id, status, requested_at);
CREATE INDEX IF NOT EXISTS idx_school_enrollments_division ON public.school_enrollments(division_id) WHERE status = 'ACTIVE';
CREATE INDEX IF NOT EXISTS idx_school_enrollments_student ON public.school_enrollments(student_id);

-- 4. Cuotas (una por inscripción y mes) y libro de la escuela
CREATE TABLE IF NOT EXISTS public.school_fees (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  enrollment_id     uuid NOT NULL REFERENCES public.school_enrollments(id) ON DELETE RESTRICT,
  school_id         uuid NOT NULL REFERENCES public.schools(id) ON DELETE RESTRICT,
  division_id       uuid REFERENCES public.school_divisions(id) ON DELETE SET NULL,
  period            date NOT NULL CHECK (period = date_trunc('month', period)::date),
  base_amount       bigint NOT NULL CHECK (base_amount > 0),
  commission_amount bigint NOT NULL CHECK (commission_amount >= 0),
  total_amount      bigint NOT NULL CHECK (total_amount = base_amount + commission_amount),
  due_date          date NOT NULL,
  status            public.school_fee_status NOT NULL DEFAULT 'PENDING',
  paid_at           timestamptz,
  is_first          boolean NOT NULL DEFAULT false,
  created_at        timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT school_fees_paid_shape CHECK ((status = 'PAID') = (paid_at IS NOT NULL)),
  CONSTRAINT school_fees_one_per_month UNIQUE (enrollment_id, period)
);
CREATE INDEX IF NOT EXISTS idx_school_fees_school ON public.school_fees(school_id, period);
CREATE INDEX IF NOT EXISTS idx_school_fees_status ON public.school_fees(status, due_date) WHERE status IN ('PENDING', 'OVERDUE');

CREATE TABLE IF NOT EXISTS public.school_ledger (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id     uuid NOT NULL REFERENCES public.schools(id) ON DELETE RESTRICT,
  kind          public.school_ledger_kind NOT NULL,
  amount        bigint NOT NULL CHECK (amount <> 0),
  commission    bigint NOT NULL DEFAULT 0 CHECK (commission >= 0),
  school_fee_id uuid REFERENCES public.school_fees(id) ON DELETE SET NULL,
  settlement_id uuid,   -- FK a school_settlements en la Etapa 5
  detail        text NOT NULL CHECK (char_length(detail) BETWEEN 1 AND 300),
  created_at    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT school_ledger_shape CHECK (
       (kind = 'FEE_CREDIT' AND amount > 0 AND settlement_id IS NULL)
    OR (kind = 'SETTLEMENT' AND amount < 0 AND commission = 0 AND settlement_id IS NOT NULL)
  )
);
CREATE UNIQUE INDEX IF NOT EXISTS school_ledger_one_credit ON public.school_ledger(school_fee_id) WHERE kind = 'FEE_CREDIT';
CREATE INDEX IF NOT EXISTS idx_school_ledger_school ON public.school_ledger(school_id, created_at DESC);

-- 5. Billetera: tipos nuevos (087), referencia a la inscripción o a la cuota
ALTER TABLE public.wallet_transactions
  ADD COLUMN IF NOT EXISTS school_enrollment_id uuid REFERENCES public.school_enrollments(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS school_fee_id uuid REFERENCES public.school_fees(id) ON DELETE SET NULL;
ALTER TABLE public.wallet_transactions DROP CONSTRAINT IF EXISTS wallet_tx_sign;
ALTER TABLE public.wallet_transactions ADD CONSTRAINT wallet_tx_sign CHECK (
     (kind = 'TOPUP'              AND amount > 0)
  OR (kind = 'ADJUSTMENT'         AND amount < 0)
  OR (kind = 'BOOKING_PAYMENT'    AND amount < 0)
  OR (kind = 'BOOKING_REFUND'     AND amount > 0)
  OR (kind = 'SCHOOL_HOLD'        AND amount < 0)
  OR (kind = 'SCHOOL_HOLD_REFUND' AND amount > 0)
  OR (kind = 'SCHOOL_FEE_PAYMENT' AND amount < 0)
);
ALTER TABLE public.wallet_transactions DROP CONSTRAINT IF EXISTS wallet_tx_one_target;
ALTER TABLE public.wallet_transactions ADD CONSTRAINT wallet_tx_one_target CHECK (
  (booking_id IS NOT NULL)::int + (class_booking_id IS NOT NULL)::int
  + (school_enrollment_id IS NOT NULL OR school_fee_id IS NOT NULL)::int <= 1
);
-- Una retención y a lo sumo una devolución por postulación
CREATE UNIQUE INDEX IF NOT EXISTS wallet_tx_school_one_hold ON public.wallet_transactions(school_enrollment_id)
  WHERE kind = 'SCHOOL_HOLD' AND school_enrollment_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS wallet_tx_school_one_hold_refund ON public.wallet_transactions(school_enrollment_id)
  WHERE kind = 'SCHOOL_HOLD_REFUND' AND school_enrollment_id IS NOT NULL;
-- Un pago por cuota
CREATE UNIQUE INDEX IF NOT EXISTS wallet_tx_school_one_fee_payment ON public.wallet_transactions(school_fee_id)
  WHERE kind = 'SCHOOL_FEE_PAYMENT' AND school_fee_id IS NOT NULL;

-- 6. RLS: solo lectura por permisos (todo se escribe con las funciones de abajo)
ALTER TABLE public.students           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.school_enrollments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.school_fees        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.school_ledger      ENABLE ROW LEVEL SECURITY;   -- sin políticas: solo por funciones

DROP POLICY IF EXISTS students_select ON public.students;
CREATE POLICY students_select ON public.students FOR SELECT USING (
  guardian_id = auth.uid() OR public.is_admin()
  OR EXISTS (SELECT 1 FROM public.school_enrollments e WHERE e.student_id = students.id
              AND e.status IN ('PENDING', 'WAITLIST', 'ACTIVE') AND public.my_school_kind(e.school_id) IS NOT NULL));
DROP POLICY IF EXISTS school_enrollments_select ON public.school_enrollments;
CREATE POLICY school_enrollments_select ON public.school_enrollments FOR SELECT USING (
  public.can_see_school(school_id)
  OR EXISTS (SELECT 1 FROM public.students s WHERE s.id = student_id AND s.guardian_id = auth.uid()));
DROP POLICY IF EXISTS school_fees_select ON public.school_fees;
CREATE POLICY school_fees_select ON public.school_fees FOR SELECT USING (
  public.can_see_school(school_id)
  OR EXISTS (SELECT 1 FROM public.school_enrollments e JOIN public.students s ON s.id = e.student_id
              WHERE e.id = enrollment_id AND s.guardian_id = auth.uid()));

-- 7. Movimiento de billetera de una escuela (igual que wallet_apply_class, con la referencia propia)
CREATE OR REPLACE FUNCTION public.wallet_apply_school(
  p_user uuid, p_kind public.wallet_tx_kind, p_amount bigint, p_enrollment uuid, p_fee uuid, p_detail text, p_by uuid
)
RETURNS bigint LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_balance bigint; v_new bigint;
BEGIN
  IF p_kind NOT IN ('SCHOOL_HOLD', 'SCHOOL_HOLD_REFUND', 'SCHOOL_FEE_PAYMENT') THEN
    RAISE EXCEPTION 'Movimiento inválido' USING ERRCODE = 'WL006';
  END IF;
  INSERT INTO public.wallets (user_id) VALUES (p_user) ON CONFLICT (user_id) DO NOTHING;
  SELECT balance INTO v_balance FROM public.wallets WHERE user_id = p_user FOR UPDATE;
  v_new := v_balance + p_amount;
  IF v_new < 0 THEN
    RAISE EXCEPTION 'Saldo insuficiente: necesitás % créditos y tenés %. Te faltan %.',
      public.fmt_points(-p_amount), public.fmt_points(v_balance), public.fmt_points(-v_new)
      USING ERRCODE = 'WL001',
            DETAIL = json_build_object('needed', -p_amount, 'available', v_balance, 'missing', -v_new)::text;
  END IF;
  INSERT INTO public.wallet_transactions (user_id, kind, amount, balance_after, school_enrollment_id, school_fee_id, detail, created_by)
  VALUES (p_user, p_kind, p_amount, v_new, CASE WHEN p_fee IS NULL THEN p_enrollment END, p_fee, left(p_detail, 300), p_by);
  UPDATE public.wallets SET balance = v_new, updated_at = now() WHERE user_id = p_user;
  RETURN v_new;
END;
$$;

-- 8. Balances (057/069): los movimientos de escuela son "gastado"; la cuota acreditada es "jugado"
ALTER TABLE public.business_totals_shards ADD COLUMN IF NOT EXISTS pending_to_schools bigint NOT NULL DEFAULT 0;
ALTER TABLE public.business_totals_shards ADD COLUMN IF NOT EXISTS paid_to_schools    bigint NOT NULL DEFAULT 0;

CREATE OR REPLACE FUNCTION public.bt_wallet_tx_trg()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c bigint := 0; s bigint := 0;
BEGIN
  IF TG_OP IN ('INSERT', 'UPDATE') THEN
    IF NEW.kind IN ('TOPUP', 'ADJUSTMENT') THEN c := c + NEW.amount; END IF;
    IF NEW.kind IN ('BOOKING_PAYMENT', 'BOOKING_REFUND', 'SCHOOL_HOLD', 'SCHOOL_HOLD_REFUND', 'SCHOOL_FEE_PAYMENT') THEN s := s - NEW.amount; END IF;
  END IF;
  IF TG_OP IN ('DELETE', 'UPDATE') THEN
    IF OLD.kind IN ('TOPUP', 'ADJUSTMENT') THEN c := c - OLD.amount; END IF;
    IF OLD.kind IN ('BOOKING_PAYMENT', 'BOOKING_REFUND', 'SCHOOL_HOLD', 'SCHOOL_HOLD_REFUND', 'SCHOOL_FEE_PAYMENT') THEN s := s + OLD.amount; END IF;
  END IF;
  PERFORM public.bt_apply(c, s, 0, 0, 0, 0, 0);
  RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION public.bt_school_ledger_trg()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE p bigint := 0; c bigint := 0; d bigint := 0;
BEGIN
  IF TG_OP IN ('INSERT', 'UPDATE') THEN
    d := d + NEW.amount;
    IF NEW.kind = 'FEE_CREDIT' THEN p := p + NEW.amount + NEW.commission; c := c + NEW.commission; END IF;
  END IF;
  IF TG_OP IN ('DELETE', 'UPDATE') THEN
    d := d - OLD.amount;
    IF OLD.kind = 'FEE_CREDIT' THEN p := p - OLD.amount - OLD.commission; c := c - OLD.commission; END IF;
  END IF;
  IF p <> 0 OR c <> 0 OR d <> 0 THEN
    UPDATE public.business_totals_shards
       SET played = played + p, commission = commission + c, pending_to_schools = pending_to_schools + d
     WHERE slot = public.bt_slot();
  END IF;
  RETURN NULL;
END;
$$;
DROP TRIGGER IF EXISTS bt_school_ledger ON public.school_ledger;
CREATE TRIGGER bt_school_ledger AFTER INSERT OR UPDATE OR DELETE ON public.school_ledger
  FOR EACH ROW EXECUTE FUNCTION public.bt_school_ledger_trg();
DROP TRIGGER IF EXISTS bt_truncate ON public.school_ledger;
CREATE TRIGGER bt_truncate AFTER TRUNCATE ON public.school_ledger FOR EACH STATEMENT EXECUTE FUNCTION public.bt_truncate_trg();

-- Verificación (069) + escuelas
CREATE OR REPLACE FUNCTION public.business_totals_verify()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r record; v_drift jsonb;
BEGIN
  SELECT
    (SELECT coalesce(sum(amount), 0) FROM public.wallet_transactions WHERE kind IN ('TOPUP', 'ADJUSTMENT'))
      - (SELECT sum(collected) FROM public.business_totals_shards) AS collected,
    (SELECT coalesce(-sum(amount), 0) FROM public.wallet_transactions
      WHERE kind IN ('BOOKING_PAYMENT', 'BOOKING_REFUND', 'SCHOOL_HOLD', 'SCHOOL_HOLD_REFUND', 'SCHOOL_FEE_PAYMENT'))
      - (SELECT sum(spent_net) FROM public.business_totals_shards) AS spent_net,
    (SELECT coalesce(sum(balance), 0) FROM public.wallets) - (SELECT sum(in_wallets) FROM public.business_totals_shards) AS in_wallets,
    (SELECT coalesce(sum(amount + commission) FILTER (WHERE kind = 'BOOKING_CREDIT'), 0) FROM public.venue_ledger)
      + (SELECT coalesce(sum(amount + commission) FILTER (WHERE kind = 'CLASS_CREDIT'), 0) FROM public.trainer_ledger)
      + (SELECT coalesce(sum(amount + commission) FILTER (WHERE kind = 'FEE_CREDIT'), 0) FROM public.school_ledger)
      - (SELECT sum(played) FROM public.business_totals_shards) AS played,
    (SELECT coalesce(sum(commission) FILTER (WHERE kind = 'BOOKING_CREDIT'), 0) FROM public.venue_ledger)
      + (SELECT coalesce(sum(commission) FILTER (WHERE kind = 'CLASS_CREDIT'), 0) FROM public.trainer_ledger)
      + (SELECT coalesce(sum(commission) FILTER (WHERE kind = 'FEE_CREDIT'), 0) FROM public.school_ledger)
      - (SELECT sum(commission) FROM public.business_totals_shards) AS commission,
    (SELECT coalesce(sum(amount), 0) FROM public.venue_ledger) - (SELECT sum(pending_to_venues) FROM public.business_totals_shards) AS pending_to_venues,
    (SELECT coalesce(sum(amount), 0) FROM public.venue_settlements) - (SELECT sum(paid_to_venues) FROM public.business_totals_shards) AS paid_to_venues,
    (SELECT coalesce(sum(amount), 0) FROM public.trainer_ledger) - (SELECT sum(pending_to_trainers) FROM public.business_totals_shards) AS pending_to_trainers,
    (SELECT coalesce(sum(amount), 0) FROM public.trainer_settlements) - (SELECT sum(paid_to_trainers) FROM public.business_totals_shards) AS paid_to_trainers,
    (SELECT coalesce(sum(amount), 0) FROM public.school_ledger) - (SELECT sum(pending_to_schools) FROM public.business_totals_shards) AS pending_to_schools
  INTO r;
  v_drift := to_jsonb(r);
  IF r.collected = 0 AND r.spent_net = 0 AND r.in_wallets = 0 AND r.played = 0 AND r.commission = 0
     AND r.pending_to_venues = 0 AND r.paid_to_venues = 0 AND r.pending_to_trainers = 0 AND r.paid_to_trainers = 0
     AND r.pending_to_schools = 0 THEN
    RETURN jsonb_build_object('ok', true);
  END IF;
  UPDATE public.business_totals_shards
     SET collected = collected + r.collected, spent_net = spent_net + r.spent_net, in_wallets = in_wallets + r.in_wallets,
         played = played + r.played, commission = commission + r.commission,
         pending_to_venues = pending_to_venues + r.pending_to_venues, paid_to_venues = paid_to_venues + r.paid_to_venues,
         pending_to_trainers = pending_to_trainers + r.pending_to_trainers, paid_to_trainers = paid_to_trainers + r.paid_to_trainers,
         pending_to_schools = pending_to_schools + r.pending_to_schools
   WHERE slot = 0;
  INSERT INTO public.business_totals_audit(drift) VALUES (v_drift);
  RETURN jsonb_build_object('ok', false, 'corrected', v_drift);
END;
$$;

-- Tarjetas de Balances: suma lo pendiente de pagar a escuelas (las pantallas de pagos llegan en la Etapa 5)
DO $$
DECLARE v_def text := pg_get_functiondef('public.admin_balances_summary()'::regprocedure); v_new text;
BEGIN
  v_new := replace(v_def, '''balanced'',',
    '''pendingToSchools'',    (SELECT coalesce(sum(pending_to_schools), 0) FROM public.business_totals_shards),
    ''paidToSchools'',       (SELECT coalesce(sum(paid_to_schools), 0) FROM public.business_totals_shards),
    ''balanced'',');
  IF v_new = v_def THEN RAISE EXCEPTION '088: no se encontró balanced en admin_balances_summary'; END IF;
  EXECUTE v_new;
END $$;

-- 9. Cuentas de una cuota
-- Cuota de un mes para una división: mes completo, o proporcional desde el día p_from (contándolo) (F13, F29)
CREATE OR REPLACE FUNCTION public.school_fee_amounts(p_fee integer, p_percent numeric, p_from date, p_prorated boolean,
  OUT base bigint, OUT commission bigint, OUT total bigint)
LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE
  v_days int := extract(day FROM (date_trunc('month', p_from) + interval '1 month - 1 day'))::int;
  v_left int := v_days - extract(day FROM p_from)::int + 1;
BEGIN
  base := CASE WHEN p_prorated THEN greatest(round(p_fee::numeric * v_left / v_days), 1) ELSE p_fee END;
  commission := round(base * p_percent / 100);
  total := base + commission;
END;
$$;

-- "Juan Pérez (Sub 10) · Escuelita X"
CREATE OR REPLACE FUNCTION public.school_enrollment_label(p_enrollment uuid)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT btrim(st.first_name || ' ' || st.last_name) || coalesce(' (' || d.name || ')', '') || ' · ' || s.name
    FROM public.school_enrollments e
    JOIN public.students st ON st.id = e.student_id
    JOIN public.schools s ON s.id = e.school_id
    LEFT JOIN public.school_divisions d ON d.id = coalesce(e.division_id, e.requested_division_id)
   WHERE e.id = p_enrollment;
$$;

-- Lugares ocupados de una división (solo alumnos activos; las postulaciones no ocupan)
CREATE OR REPLACE FUNCTION public.school_division_taken(p_division uuid)
RETURNS int LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT count(*)::int FROM public.school_enrollments WHERE division_id = p_division AND status = 'ACTIVE';
$$;

-- 10. Emails de la escuela: cola que procesa el cron (fuera de la transacción, una sola vez)
CREATE TABLE IF NOT EXISTS public.school_email_queue (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind       text NOT NULL CHECK (kind IN ('APPLICATION_NEW', 'APPLICATION_APPROVED', 'APPLICATION_REJECTED', 'APPROVAL_NEEDS_CREDITS')),
  to_user    uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  data       jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  sent_at    timestamptz
);
CREATE INDEX IF NOT EXISTS idx_school_email_queue_pending ON public.school_email_queue(created_at) WHERE sent_at IS NULL;
ALTER TABLE public.school_email_queue ENABLE ROW LEVEL SECURITY;   -- sin políticas

CREATE OR REPLACE FUNCTION public.claim_school_emails(p_limit int DEFAULT 100)
RETURNS TABLE (kind text, email text, first_name text, data jsonb)
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  WITH c AS (
    UPDATE public.school_email_queue q SET sent_at = now()
     WHERE q.id IN (SELECT id FROM public.school_email_queue WHERE sent_at IS NULL ORDER BY created_at
                     LIMIT least(greatest(coalesce(p_limit, 100), 1), 500) FOR UPDATE SKIP LOCKED)
    RETURNING q.*
  )
  SELECT c.kind, p.email, p.first_name, c.data FROM c JOIN public.profiles p ON p.id = c.to_user;
$$;

-- 11. Adulto responsable: sus hijos (F6, F31)
CREATE OR REPLACE FUNCTION public.guardian_save_student(
  p_id uuid, p_first_name text, p_last_name text, p_birth_date date, p_dni text, p_emergency_name text, p_emergency_phone text
)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_me  uuid := auth.uid();
  v_dni text := regexp_replace(coalesce(p_dni, ''), '\D', '', 'g');
  v_id  uuid := p_id;
BEGIN
  IF v_me IS NULL THEN RAISE EXCEPTION 'Iniciá sesión' USING ERRCODE = 'SC001'; END IF;
  IF p_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.students WHERE id = p_id AND guardian_id = v_me) THEN
    RAISE EXCEPTION 'Alumno no encontrado' USING ERRCODE = 'SC003';
  END IF;
  IF char_length(btrim(coalesce(p_first_name, ''))) NOT BETWEEN 1 AND 60 OR char_length(btrim(coalesce(p_last_name, ''))) NOT BETWEEN 1 AND 60 THEN
    RAISE EXCEPTION 'El nombre y el apellido son obligatorios (hasta 60 caracteres)' USING ERRCODE = 'SC002';
  END IF;
  IF p_birth_date IS NULL OR p_birth_date > public.ar_date(now()) OR p_birth_date < public.ar_date(now()) - interval '100 years' THEN
    RAISE EXCEPTION 'Revisá la fecha de nacimiento' USING ERRCODE = 'SC002';
  END IF;
  IF v_dni !~ '^[0-9]{6,15}$' THEN
    RAISE EXCEPTION 'Revisá el DNI (solo números, entre 6 y 15)' USING ERRCODE = 'SC002';
  END IF;
  IF EXISTS (SELECT 1 FROM public.students WHERE dni = v_dni AND id IS DISTINCT FROM p_id) THEN
    RAISE EXCEPTION 'Ese DNI ya está cargado en la app por otra persona' USING ERRCODE = 'SC002';
  END IF;
  IF char_length(btrim(coalesce(p_emergency_name, ''))) NOT BETWEEN 1 AND 120 THEN
    RAISE EXCEPTION 'Cargá el nombre del contacto de emergencia' USING ERRCODE = 'SC002';
  END IF;
  IF char_length(btrim(coalesce(p_emergency_phone, ''))) NOT BETWEEN 6 AND 30 THEN
    RAISE EXCEPTION 'Cargá el teléfono del contacto de emergencia' USING ERRCODE = 'SC002';
  END IF;
  IF p_id IS NULL THEN
    INSERT INTO public.students (guardian_id, first_name, last_name, birth_date, dni, emergency_name, emergency_phone)
    VALUES (v_me, btrim(p_first_name), btrim(p_last_name), p_birth_date, v_dni, btrim(p_emergency_name), btrim(p_emergency_phone))
    RETURNING id INTO v_id;
  ELSE
    UPDATE public.students
       SET first_name = btrim(p_first_name), last_name = btrim(p_last_name), birth_date = p_birth_date, dni = v_dni,
           emergency_name = btrim(p_emergency_name), emergency_phone = btrim(p_emergency_phone), updated_at = now()
     WHERE id = p_id;
  END IF;
  RETURN v_id;
END;
$$;

-- Borrar un hijo: solo si nunca se postuló (las postulaciones son historial de dinero)
CREATE OR REPLACE FUNCTION public.guardian_delete_student(p_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.students WHERE id = p_id AND guardian_id = auth.uid()) THEN
    RAISE EXCEPTION 'Alumno no encontrado' USING ERRCODE = 'SC003';
  END IF;
  IF EXISTS (SELECT 1 FROM public.school_enrollments WHERE student_id = p_id) THEN
    RAISE EXCEPTION 'No se puede borrar: ya tiene postulaciones o inscripciones' USING ERRCODE = 'SC004';
  END IF;
  DELETE FROM public.students WHERE id = p_id;
END;
$$;

-- 12. Postular (Req. 6.1–6.4, F10, F11, F27): retiene el mes completo de la división propuesta.
--     p_answers = { "<id de pregunta>": "respuesta" }. p_expected = lo que el padre vio (WL002 si cambió).
CREATE OR REPLACE FUNCTION public.school_apply(p_student uuid, p_division uuid, p_answers jsonb, p_expected bigint)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_me      uuid := auth.uid();
  d         record;
  v_pct     numeric;
  v_hold    bigint;
  v_answers jsonb := '{}'::jsonb;
  q         record;
  v_ans     text;
  v_status  public.school_enrollment_status;
  v_id      uuid;
BEGIN
  IF v_me IS NULL THEN RAISE EXCEPTION 'Iniciá sesión' USING ERRCODE = 'SC001'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.students WHERE id = p_student AND guardian_id = v_me) THEN
    RAISE EXCEPTION 'Alumno no encontrado' USING ERRCODE = 'SC003';
  END IF;
  SELECT dv.*, s.commission_percent, s.status AS school_status, s.name AS school_name INTO d
    FROM public.school_divisions dv JOIN public.schools s ON s.id = dv.school_id WHERE dv.id = p_division;
  IF NOT FOUND OR NOT d.is_active THEN RAISE EXCEPTION 'Esa división no está disponible' USING ERRCODE = 'SC003'; END IF;
  IF d.school_status <> 'PUBLISHED' THEN RAISE EXCEPTION 'Esta escuela no está recibiendo postulaciones' USING ERRCODE = 'SC004'; END IF;
  IF EXISTS (SELECT 1 FROM public.school_enrollments WHERE school_id = d.school_id AND student_id = p_student
              AND status IN ('PENDING', 'WAITLIST', 'ACTIVE')) THEN
    RAISE EXCEPTION 'Este alumno ya tiene una postulación o inscripción en esta escuela' USING ERRCODE = 'SC004';
  END IF;

  -- Respuestas: solo las preguntas de la escuela; las obligatorias, completas (5.3)
  FOR q IN SELECT id, text, required FROM public.school_questions WHERE school_id = d.school_id ORDER BY position LOOP
    v_ans := btrim(coalesce(p_answers ->> q.id::text, ''));
    IF q.required AND v_ans = '' THEN
      RAISE EXCEPTION 'Respondé: %', q.text USING ERRCODE = 'SC002';
    END IF;
    IF char_length(v_ans) > 500 THEN
      RAISE EXCEPTION 'La respuesta a "%" puede tener hasta 500 caracteres', q.text USING ERRCODE = 'SC002';
    END IF;
    IF v_ans <> '' THEN v_answers := v_answers || jsonb_build_object(q.id::text, v_ans); END IF;
  END LOOP;

  v_hold := public.school_final_fee(d.monthly_fee, d.commission_percent);
  IF p_expected IS NOT NULL AND p_expected <> v_hold THEN
    RAISE EXCEPTION 'La cuota de esta división cambió a % créditos. Revisala antes de postular.', public.fmt_points(v_hold)
      USING ERRCODE = 'WL002', DETAIL = json_build_object('total', v_hold)::text;
  END IF;

  -- Con lugar: pendiente de aprobación; llena: lista de espera (F11)
  PERFORM 1 FROM public.school_divisions WHERE id = p_division FOR UPDATE;
  v_status := CASE WHEN public.school_division_taken(p_division) < d.capacity THEN 'PENDING' ELSE 'WAITLIST' END;

  INSERT INTO public.school_enrollments (school_id, student_id, requested_division_id, status, answers, hold_amount, created_by)
  VALUES (d.school_id, p_student, p_division, v_status, v_answers, v_hold, v_me)
  RETURNING id INTO v_id;
  -- Retiene (sin saldo -> WL001 y no se crea nada)
  PERFORM public.wallet_apply_school(v_me, 'SCHOOL_HOLD', -v_hold, v_id, NULL,
    'Reserva de lugar — ' || public.school_enrollment_label(v_id), v_me);

  INSERT INTO public.school_email_queue (kind, to_user, data)
  SELECT 'APPLICATION_NEW', m.user_id, jsonb_build_object('school', d.school_name, 'student', public.school_enrollment_label(v_id),
         'waitlist', v_status = 'WAITLIST', 'schoolId', d.school_id)
    FROM public.school_members m WHERE m.school_id = d.school_id AND m.kind = 'ADMIN';

  RETURN json_build_object('enrollmentId', v_id, 'status', v_status, 'held', v_hold);
END;
$$;

-- Devuelve lo retenido de una postulación (todo o una parte). Interna.
CREATE OR REPLACE FUNCTION public.school_release_hold(p_enrollment uuid, p_amount bigint, p_by uuid, p_detail text)
RETURNS bigint LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_user uuid;
BEGIN
  IF coalesce(p_amount, 0) <= 0 THEN RETURN 0; END IF;
  SELECT st.guardian_id INTO v_user FROM public.school_enrollments e JOIN public.students st ON st.id = e.student_id
   WHERE e.id = p_enrollment;
  PERFORM public.wallet_apply_school(v_user, 'SCHOOL_HOLD_REFUND', p_amount, p_enrollment, NULL, p_detail, p_by);
  RETURN p_amount;
END;
$$;

-- Retirar la postulación (padre): vuelve el 100% de lo retenido (F10, F27)
CREATE OR REPLACE FUNCTION public.school_withdraw(p_enrollment uuid)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e record; v_back bigint;
BEGIN
  SELECT en.* INTO e FROM public.school_enrollments en JOIN public.students st ON st.id = en.student_id
   WHERE en.id = p_enrollment AND st.guardian_id = auth.uid() FOR UPDATE OF en;
  IF NOT FOUND THEN RAISE EXCEPTION 'Postulación no encontrada' USING ERRCODE = 'SC003'; END IF;
  IF e.status NOT IN ('PENDING', 'WAITLIST') THEN
    RAISE EXCEPTION 'Esta postulación ya fue resuelta' USING ERRCODE = 'SC004';
  END IF;
  UPDATE public.school_enrollments SET status = 'WITHDRAWN', ended_at = now(), ended_by = auth.uid() WHERE id = p_enrollment;
  v_back := public.school_release_hold(p_enrollment, e.hold_amount, auth.uid(),
    'Devolución de reserva de lugar — ' || public.school_enrollment_label(p_enrollment));
  RETURN json_build_object('withdrawn', true, 'refunded', v_back);
END;
$$;

-- 13. La escuela decide (Req. 6.5–6.8, F9, F11, F13, F17, F29, F32).
--     Aprobar: en p_division (o la propuesta), con lugar. Se cobra la primera cuota del mes actual con lo retenido.
--     Si el padre no tiene saldo para la diferencia, no se aprueba y se le avisa por email (no es un error).
CREATE OR REPLACE FUNCTION public.school_decide(p_enrollment uuid, p_approve boolean, p_division uuid, p_reason text)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  e        record;
  d        record;
  sc       record;
  v_guard  uuid;
  v_day    date := public.ar_date(now());
  v_amt    record;
  v_diff   bigint;
  v_bal    bigint;
  v_fee    uuid;
  v_label  text;
BEGIN
  SELECT * INTO e FROM public.school_enrollments WHERE id = p_enrollment FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Postulación no encontrada' USING ERRCODE = 'SC003'; END IF;
  PERFORM public.require_school_admin(e.school_id);
  IF e.status NOT IN ('PENDING', 'WAITLIST') THEN RAISE EXCEPTION 'Esta postulación ya fue resuelta' USING ERRCODE = 'SC004'; END IF;
  SELECT guardian_id INTO v_guard FROM public.students WHERE id = e.student_id;
  SELECT * INTO sc FROM public.schools WHERE id = e.school_id;
  v_label := public.school_enrollment_label(p_enrollment);

  IF NOT p_approve THEN
    IF p_reason IS NOT NULL AND char_length(btrim(p_reason)) > 300 THEN
      RAISE EXCEPTION 'El motivo puede tener hasta 300 caracteres' USING ERRCODE = 'SC002';
    END IF;
    UPDATE public.school_enrollments SET status = 'REJECTED', decided_at = now(), decided_by = auth.uid(),
           reject_reason = NULLIF(btrim(coalesce(p_reason, '')), '') WHERE id = p_enrollment;
    PERFORM public.school_release_hold(p_enrollment, e.hold_amount, auth.uid(), 'Devolución de reserva de lugar — ' || v_label);
    INSERT INTO public.school_email_queue (kind, to_user, data)
    VALUES ('APPLICATION_REJECTED', v_guard, jsonb_build_object('school', sc.name, 'student', v_label,
            'reason', NULLIF(btrim(coalesce(p_reason, '')), ''), 'refunded', e.hold_amount));
    RETURN json_build_object('approved', false, 'rejected', true, 'refunded', e.hold_amount);
  END IF;

  SELECT * INTO d FROM public.school_divisions WHERE id = coalesce(p_division, e.requested_division_id) FOR UPDATE;
  IF NOT FOUND OR d.school_id <> e.school_id OR NOT d.is_active THEN
    RAISE EXCEPTION 'Elegí una división activa de la escuela' USING ERRCODE = 'SC002';
  END IF;
  IF public.school_division_taken(d.id) >= d.capacity THEN
    RAISE EXCEPTION 'La división % está llena (cupo de %). Elegí otra o liberá un lugar.', d.name, d.capacity USING ERRCODE = 'SC004';
  END IF;

  SELECT * INTO v_amt FROM public.school_fee_amounts(d.monthly_fee, sc.commission_percent, v_day, sc.first_fee_mode = 'PRORATED');
  v_diff := v_amt.total - e.hold_amount;
  IF v_diff > 0 THEN
    -- Falta: sin saldo no se aprueba en esta división (F32); se le avisa al padre que cargue créditos
    INSERT INTO public.wallets (user_id) VALUES (v_guard) ON CONFLICT (user_id) DO NOTHING;
    SELECT balance INTO v_bal FROM public.wallets WHERE user_id = v_guard FOR UPDATE;
    IF v_bal < v_diff THEN
      INSERT INTO public.school_email_queue (kind, to_user, data)
      VALUES ('APPROVAL_NEEDS_CREDITS', v_guard, jsonb_build_object('school', sc.name, 'student', v_label,
              'division', d.name, 'missing', v_diff - v_bal));
      RETURN json_build_object('approved', false, 'needsCredits', true, 'missing', v_diff - v_bal);
    END IF;
  END IF;

  -- Primera cuota del mes actual, pagada con lo retenido (+ la diferencia, o se devuelve lo que sobra)
  INSERT INTO public.school_fees (enrollment_id, school_id, division_id, period, base_amount, commission_amount, total_amount,
                                  due_date, status, paid_at, is_first)
  VALUES (p_enrollment, e.school_id, d.id, date_trunc('month', v_day)::date, v_amt.base, v_amt.commission, v_amt.total,
          (date_trunc('month', v_day) + interval '9 days')::date, 'PAID', now(), true)
  RETURNING id INTO v_fee;
  IF v_diff > 0 THEN
    PERFORM public.wallet_apply_school(v_guard, 'SCHOOL_FEE_PAYMENT', -v_diff, NULL, v_fee,
      'Diferencia de la primera cuota — ' || v_label, auth.uid());
  ELSIF v_diff < 0 THEN
    PERFORM public.school_release_hold(p_enrollment, -v_diff, auth.uid(), 'Devolución de la diferencia de la primera cuota — ' || v_label);
  END IF;

  -- A la escuela, apenas se paga (F17): la cuota entera; la comisión queda registrada aparte
  INSERT INTO public.school_ledger (school_id, kind, amount, commission, school_fee_id, detail)
  VALUES (e.school_id, 'FEE_CREDIT', v_amt.base, v_amt.commission, v_fee, left('Cuota — ' || v_label, 300));

  UPDATE public.school_enrollments
     SET status = 'ACTIVE', division_id = d.id, decided_at = now(), decided_by = auth.uid()
   WHERE id = p_enrollment;
  INSERT INTO public.school_email_queue (kind, to_user, data)
  VALUES ('APPLICATION_APPROVED', v_guard, jsonb_build_object('school', sc.name, 'student', public.school_enrollment_label(p_enrollment),
          'division', d.name, 'charged', v_amt.total, 'refunded', greatest(-v_diff, 0)));
  RETURN json_build_object('approved', true, 'charged', v_amt.total, 'refunded', greatest(-v_diff, 0), 'extra', greatest(v_diff, 0));
END;
$$;

-- 14. Baja (F19): la escuela o el padre. Sin devolución; las cuotas sin pagar se anulan (las vencidas quedan).
CREATE OR REPLACE FUNCTION public.school_drop(p_enrollment uuid)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e record; v_guard uuid;
BEGIN
  SELECT * INTO e FROM public.school_enrollments WHERE id = p_enrollment FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Inscripción no encontrada' USING ERRCODE = 'SC003'; END IF;
  SELECT guardian_id INTO v_guard FROM public.students WHERE id = e.student_id;
  IF NOT (v_guard = auth.uid() OR public.is_admin() OR public.my_school_kind(e.school_id) = 'ADMIN') THEN
    RAISE EXCEPTION 'No autorizado' USING ERRCODE = 'SC001';
  END IF;
  IF e.status <> 'ACTIVE' THEN RAISE EXCEPTION 'El alumno no está activo en la escuela' USING ERRCODE = 'SC004'; END IF;
  UPDATE public.school_enrollments SET status = 'DROPPED', ended_at = now(), ended_by = auth.uid() WHERE id = p_enrollment;
  UPDATE public.school_fees SET status = 'VOID' WHERE enrollment_id = p_enrollment AND status = 'PENDING';
  RETURN json_build_object('dropped', true);
END;
$$;

-- 15. Cambio de división (F20): con lugar; desde el mes siguiente paga la cuota nueva
CREATE OR REPLACE FUNCTION public.school_move_student(p_enrollment uuid, p_division uuid)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e record; d record;
BEGIN
  SELECT * INTO e FROM public.school_enrollments WHERE id = p_enrollment FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Inscripción no encontrada' USING ERRCODE = 'SC003'; END IF;
  PERFORM public.require_school_admin(e.school_id);
  IF e.status <> 'ACTIVE' THEN RAISE EXCEPTION 'El alumno no está activo en la escuela' USING ERRCODE = 'SC004'; END IF;
  SELECT * INTO d FROM public.school_divisions WHERE id = p_division FOR UPDATE;
  IF NOT FOUND OR d.school_id <> e.school_id OR NOT d.is_active THEN
    RAISE EXCEPTION 'Elegí una división activa de la escuela' USING ERRCODE = 'SC002';
  END IF;
  IF d.id = e.division_id THEN RETURN json_build_object('moved', false); END IF;
  IF public.school_division_taken(d.id) >= d.capacity THEN
    RAISE EXCEPTION 'La división % está llena (cupo de %)', d.name, d.capacity USING ERRCODE = 'SC004';
  END IF;
  UPDATE public.school_enrollments SET division_id = d.id WHERE id = p_enrollment;
  RETURN json_build_object('moved', true);
END;
$$;

-- 16. Divisiones con alumnos (Req. 4.3, 4.4): el cupo no baja de los activos y no se borran
CREATE OR REPLACE FUNCTION public.school_division_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_taken int;
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF EXISTS (SELECT 1 FROM public.school_enrollments WHERE division_id = OLD.id) THEN
      RAISE EXCEPTION 'La división % tiene o tuvo alumnos: desactivala en vez de borrarla', OLD.name USING ERRCODE = 'SC004';
    END IF;
    RETURN OLD;
  END IF;
  IF NEW.capacity < OLD.capacity THEN
    v_taken := public.school_division_taken(NEW.id);
    IF NEW.capacity < v_taken THEN
      RAISE EXCEPTION 'La división tiene % alumnos activos: el cupo no puede ser menor', v_taken USING ERRCODE = 'SC004';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS school_division_guard ON public.school_divisions;
CREATE TRIGGER school_division_guard BEFORE UPDATE OF capacity OR DELETE ON public.school_divisions
  FOR EACH ROW EXECUTE FUNCTION public.school_division_guard();

-- 17. Lecturas
-- Edad en años a hoy (hora AR)
CREATE OR REPLACE FUNCTION public.age_years(p_birth date)
RETURNS int LANGUAGE sql STABLE AS $$
  SELECT extract(year FROM age(public.ar_date(now()), p_birth))::int;
$$;

-- Padre: sus hijos con sus postulaciones e inscripciones (grupos de WhatsApp solo con alumno activo, F28)
CREATE OR REPLACE FUNCTION public.my_students()
RETURNS json LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(json_agg(json_build_object(
    'studentId', st.id, 'firstName', st.first_name, 'lastName', st.last_name, 'birthDate', st.birth_date,
    'age', public.age_years(st.birth_date), 'dni', st.dni, 'emergencyName', st.emergency_name, 'emergencyPhone', st.emergency_phone,
    'enrollments', coalesce((SELECT json_agg(json_build_object(
        'enrollmentId', e.id, 'schoolId', s.id, 'schoolName', s.name, 'schoolLogoUrl', s.logo_url, 'status', e.status,
        'divisionName', d.name, 'requestedDivisionName', rd.name, 'holdAmount', e.hold_amount,
        'requestedAt', e.requested_at, 'decidedAt', e.decided_at, 'rejectReason', e.reject_reason, 'endedAt', e.ended_at,
        'waitlistPosition', CASE WHEN e.status = 'WAITLIST' THEN (
            SELECT count(*) FROM public.school_enrollments w
             WHERE w.requested_division_id = e.requested_division_id AND w.status = 'WAITLIST' AND w.requested_at <= e.requested_at) END,
        'whatsappSchool', CASE WHEN e.status = 'ACTIVE' THEN s.whatsapp_group_url END,
        'whatsappDivision', CASE WHEN e.status = 'ACTIVE' THEN d.whatsapp_group_url END,
        'fees', coalesce((SELECT json_agg(json_build_object('feeId', f.id, 'period', f.period, 'total', f.total_amount,
                   'status', f.status, 'dueDate', f.due_date, 'paidAt', f.paid_at) ORDER BY f.period DESC)
                   FROM public.school_fees f WHERE f.enrollment_id = e.id), '[]'::json))
      ORDER BY e.requested_at DESC)
      FROM public.school_enrollments e JOIN public.schools s ON s.id = e.school_id
      LEFT JOIN public.school_divisions d ON d.id = e.division_id
      LEFT JOIN public.school_divisions rd ON rd.id = e.requested_division_id
      WHERE e.student_id = st.id), '[]'::json))
    ORDER BY st.first_name), '[]'::json)
    FROM public.students st WHERE st.guardian_id = auth.uid();
$$;

-- Escuela: postulaciones pendientes y lista de espera, en orden de llegada (6.5). Datos solo para la escuela (5.2).
CREATE OR REPLACE FUNCTION public.school_applications(p_school uuid)
RETURNS json LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public.require_school_member(p_school);
  RETURN coalesce((SELECT json_agg(json_build_object(
      'enrollmentId', e.id, 'status', e.status, 'requestedAt', e.requested_at, 'holdAmount', e.hold_amount,
      'requestedDivisionId', e.requested_division_id, 'requestedDivisionName', rd.name,
      'student', json_build_object('firstName', st.first_name, 'lastName', st.last_name, 'birthDate', st.birth_date,
                 'age', public.age_years(st.birth_date), 'dni', st.dni, 'emergencyName', st.emergency_name, 'emergencyPhone', st.emergency_phone),
      'guardian', json_build_object('name', public.person_name(st.guardian_id), 'email', g.email, 'phone', g.phone),
      'answers', coalesce((SELECT json_agg(json_build_object('question', q.text, 'answer', e.answers ->> q.id::text) ORDER BY q.position)
                             FROM public.school_questions q WHERE q.school_id = e.school_id AND e.answers ? q.id::text), '[]'::json))
    ORDER BY (e.status = 'WAITLIST'), e.requested_at)
    FROM public.school_enrollments e
    JOIN public.students st ON st.id = e.student_id
    JOIN public.profiles g ON g.id = st.guardian_id
    LEFT JOIN public.school_divisions rd ON rd.id = e.requested_division_id
   WHERE e.school_id = p_school AND e.status IN ('PENDING', 'WAITLIST')), '[]'::json);
END;
$$;

-- Escuela: alumnos (activos por defecto; también los dados de baja) con contacto del adulto
CREATE OR REPLACE FUNCTION public.school_students(p_school uuid, p_division uuid DEFAULT NULL, p_status text DEFAULT 'ACTIVE', p_search text DEFAULT NULL)
RETURNS json LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_q text := lower(btrim(left(coalesce(p_search, ''), 100)));
BEGIN
  PERFORM public.require_school_member(p_school);
  IF coalesce(p_status, 'ACTIVE') NOT IN ('ACTIVE', 'DROPPED') THEN RAISE EXCEPTION 'Estado inválido' USING ERRCODE = 'SC002'; END IF;
  RETURN coalesce((SELECT json_agg(json_build_object(
      'enrollmentId', e.id, 'status', e.status, 'divisionId', e.division_id, 'divisionName', d.name,
      'since', e.decided_at, 'endedAt', e.ended_at,
      'student', json_build_object('firstName', st.first_name, 'lastName', st.last_name, 'birthDate', st.birth_date,
                 'age', public.age_years(st.birth_date), 'dni', st.dni, 'emergencyName', st.emergency_name, 'emergencyPhone', st.emergency_phone),
      'guardian', json_build_object('name', public.person_name(st.guardian_id), 'email', g.email, 'phone', g.phone),
      'overdueFees', (SELECT count(*) FROM public.school_fees f WHERE f.enrollment_id = e.id AND f.status = 'OVERDUE'),
      'upToDate', NOT EXISTS (SELECT 1 FROM public.school_fees f WHERE f.enrollment_id = e.id AND f.status = 'OVERDUE'))
    ORDER BY d.name, st.last_name, st.first_name)
    FROM public.school_enrollments e
    JOIN public.students st ON st.id = e.student_id
    JOIN public.profiles g ON g.id = st.guardian_id
    LEFT JOIN public.school_divisions d ON d.id = e.division_id
   WHERE e.school_id = p_school AND e.status = coalesce(p_status, 'ACTIVE')::public.school_enrollment_status
     AND (p_division IS NULL OR e.division_id = p_division)
     AND (v_q = '' OR position(v_q IN lower(st.first_name || ' ' || st.last_name)) > 0 OR st.dni LIKE v_q || '%')), '[]'::json);
END;
$$;

-- 18. Perfil público: lugares libres por división y preguntas para postular
DO $$
DECLARE v_def text := pg_get_functiondef('public.school_public_profile(uuid)'::regprocedure); v_new text;
BEGIN
  v_new := replace(v_def, '''capacity'', d.capacity,',
    '''capacity'', d.capacity, ''spotsLeft'', greatest(d.capacity - public.school_division_taken(d.id), 0),');
  v_new := replace(v_new, '''sportName'', sp.name, ''status'', s.status,',
    '''sportName'', sp.name, ''status'', s.status,
      ''questions'', coalesce((SELECT json_agg(json_build_object(''id'', q.id, ''text'', q.text, ''required'', q.required) ORDER BY q.position)
                                FROM public.school_questions q WHERE q.school_id = s.id), ''[]''::json),');
  IF v_new = v_def OR position('spotsLeft' IN v_new) = 0 OR position('questions' IN v_new) = 0 THEN
    RAISE EXCEPTION '088: no se pudo ajustar school_public_profile';
  END IF;
  EXECUTE v_new;
END $$;

-- 19. Permisos
DO $$
DECLARE f text;
BEGIN
  FOREACH f IN ARRAY ARRAY[
    'wallet_apply_school(uuid, public.wallet_tx_kind, bigint, uuid, uuid, text, uuid)', 'bt_school_ledger_trg()',
    'school_release_hold(uuid, bigint, uuid, text)', 'school_division_guard()', 'claim_school_emails(int)',
    'school_enrollment_label(uuid)'
  ] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION public.%s FROM PUBLIC, anon, authenticated', f);
  END LOOP;
  EXECUTE 'GRANT EXECUTE ON FUNCTION public.claim_school_emails(int) TO service_role';
  FOREACH f IN ARRAY ARRAY['school_division_taken(uuid)', 'age_years(date)',
                           'school_fee_amounts(integer, numeric, date, boolean)'] LOOP
    EXECUTE format('GRANT EXECUTE ON FUNCTION public.%s TO anon, authenticated', f);
  END LOOP;
  FOREACH f IN ARRAY ARRAY[
    'guardian_save_student(uuid, text, text, date, text, text, text)', 'guardian_delete_student(uuid)',
    'school_apply(uuid, uuid, jsonb, bigint)', 'school_withdraw(uuid)', 'school_decide(uuid, boolean, uuid, text)',
    'school_drop(uuid)', 'school_move_student(uuid, uuid)', 'my_students()', 'school_applications(uuid)',
    'school_students(uuid, uuid, text, text)'
  ] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION public.%s FROM PUBLIC, anon', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION public.%s TO authenticated', f);
  END LOOP;
END $$;

-- 20. Los totales de Balances, recalculados con las reglas nuevas (no hay movimientos de escuela todavía)
DO $$ BEGIN PERFORM public.business_totals_verify(); END $$;

NOTIFY pgrst, 'reload schema';
