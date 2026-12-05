-- ============================================================
-- 092 — Escuelas de fútbol, Etapa 5: dinero de la escuela y estadísticas
-- (spec .kiro/specs/escuela-futbol, Req. 12 y 13; F18, F25)
--
-- Pagos a pedido (paralelo exacto a entrenadores, 069):
--   - Saldo de la escuela = cuotas acreditadas (school_ledger FEE_CREDIT) − pagos recibidos.
--   - Un administrador de la escuela solicita el pago (una pendiente a la vez); el admin general
--     lo paga (número de transferencia o comprobante en settlement-receipts/schools/<id>/) o lo
--     rechaza con motivo. También puede pagar sin solicitud, hasta lo disponible.
--   - Balances: "Pagado a escuelas" (paid_to_schools) y "Pendiente" (pending_to_schools) cuadran.
--   - Historial global de créditos: suma los pagos a escuelas (SCHOOL_SETTLEMENT).
-- Avisos: SCHOOL_PAYOUT_REQUESTED in-app al admin general; email a los administradores de la
--   escuela cuando se paga o se rechaza (cola school_email_queue).
-- Estadísticas: get_school_stats (escuela o todas) y admin_school_students (listado global).
-- ============================================================

-- ------------------------------------------------------------
-- 1. Tablas de pagos
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.school_settlements (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id    uuid NOT NULL REFERENCES public.schools(id) ON DELETE RESTRICT,
  amount       bigint NOT NULL CHECK (amount > 0),
  transfer_ref text CHECK (transfer_ref IS NULL OR char_length(btrim(transfer_ref)) BETWEEN 1 AND 120),
  receipt_path text CHECK (receipt_path IS NULL OR char_length(receipt_path) BETWEEN 1 AND 300),
  created_by   uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT school_settlements_receipt CHECK (transfer_ref IS NOT NULL OR receipt_path IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS idx_school_settlements_school ON public.school_settlements(school_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_school_settlements_created ON public.school_settlements(created_at DESC);

-- La columna ya existía (088) esperando esta tabla
DO $$ BEGIN
  ALTER TABLE public.school_ledger ADD CONSTRAINT school_ledger_settlement_fk
    FOREIGN KEY (settlement_id) REFERENCES public.school_settlements(id) ON DELETE RESTRICT;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS public.school_payout_requests (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id     uuid NOT NULL REFERENCES public.schools(id) ON DELETE RESTRICT,
  amount        bigint NOT NULL CHECK (amount > 0),
  status        public.payout_request_status NOT NULL DEFAULT 'PENDING',
  requested_by  uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  requested_at  timestamptz NOT NULL DEFAULT now(),
  resolved_by   uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  resolved_at   timestamptz,
  reject_reason text CHECK (reject_reason IS NULL OR char_length(btrim(reject_reason)) BETWEEN 3 AND 300),
  settlement_id uuid REFERENCES public.school_settlements(id) ON DELETE RESTRICT,
  CONSTRAINT school_payout_request_shape CHECK (
       (status = 'PENDING'  AND resolved_at IS NULL     AND settlement_id IS NULL     AND reject_reason IS NULL)
    OR (status = 'PAID'     AND resolved_at IS NOT NULL AND settlement_id IS NOT NULL AND reject_reason IS NULL)
    OR (status = 'REJECTED' AND resolved_at IS NOT NULL AND settlement_id IS NULL     AND reject_reason IS NOT NULL)
  )
);
CREATE UNIQUE INDEX IF NOT EXISTS school_payout_one_pending ON public.school_payout_requests(school_id) WHERE status = 'PENDING';
CREATE INDEX IF NOT EXISTS idx_school_payout_requests_school ON public.school_payout_requests(school_id, requested_at DESC);

-- Sin políticas: se leen y escriben solo con las funciones de abajo
ALTER TABLE public.school_settlements     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.school_payout_requests ENABLE ROW LEVEL SECURITY;

-- Comprobantes: schools/<school_id>/archivo. Los administradores de la escuela ven los suyos (la carga es del admin, 043).
CREATE OR REPLACE FUNCTION public.can_read_school_receipt(p_name text)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_folder text := split_part(p_name, '/', 2);
BEGIN
  IF split_part(p_name, '/', 1) <> 'schools'
     OR v_folder !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    RETURN false;
  END IF;
  RETURN public.my_school_kind(v_folder::uuid) = 'ADMIN';
END;
$$;
DROP POLICY IF EXISTS "receipts_read_school" ON storage.objects;
CREATE POLICY "receipts_read_school" ON storage.objects
  FOR SELECT USING (bucket_id = 'settlement-receipts' AND public.can_read_school_receipt(name));

-- Emails a los administradores de la escuela
ALTER TABLE public.school_email_queue DROP CONSTRAINT IF EXISTS school_email_queue_kind_check;
ALTER TABLE public.school_email_queue ADD CONSTRAINT school_email_queue_kind_check CHECK (kind IN (
  'APPLICATION_NEW', 'APPLICATION_APPROVED', 'APPLICATION_REJECTED', 'APPROVAL_NEEDS_CREDITS',
  'FEE_GENERATED', 'FEE_DUE_SOON', 'FEE_OVERDUE', 'FEE_PAID',
  'OBSERVATION_SHARED', 'ACTIVITY_SHARED', 'CLASS_SUSPENDED',
  'SCHOOL_PAYOUT_PAID', 'SCHOOL_PAYOUT_REJECTED'
));

-- ------------------------------------------------------------
-- 2. Balances (057/069/088): lo pagado a escuelas
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.bt_school_settlements_trg()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE a bigint := 0;
BEGIN
  IF TG_OP IN ('INSERT', 'UPDATE') THEN a := a + NEW.amount; END IF;
  IF TG_OP IN ('DELETE', 'UPDATE') THEN a := a - OLD.amount; END IF;
  IF a <> 0 THEN
    UPDATE public.business_totals_shards SET paid_to_schools = paid_to_schools + a WHERE slot = public.bt_slot();
  END IF;
  RETURN NULL;
END;
$$;
DROP TRIGGER IF EXISTS bt_school_settlements ON public.school_settlements;
CREATE TRIGGER bt_school_settlements AFTER INSERT OR UPDATE OR DELETE ON public.school_settlements
  FOR EACH ROW EXECUTE FUNCTION public.bt_school_settlements_trg();
DROP TRIGGER IF EXISTS bt_truncate ON public.school_settlements;
CREATE TRIGGER bt_truncate AFTER TRUNCATE ON public.school_settlements FOR EACH STATEMENT EXECUTE FUNCTION public.bt_truncate_trg();

-- Verificación (088) + lo pagado a escuelas
DO $$
DECLARE v_def text := pg_get_functiondef('public.business_totals_verify()'::regprocedure); v_new text;
BEGIN
  v_new := replace(v_def,
    '- (SELECT sum(pending_to_schools) FROM public.business_totals_shards) AS pending_to_schools',
    '- (SELECT sum(pending_to_schools) FROM public.business_totals_shards) AS pending_to_schools,
    (SELECT coalesce(sum(amount), 0) FROM public.school_settlements) - (SELECT sum(paid_to_schools) FROM public.business_totals_shards) AS paid_to_schools');
  v_new := replace(v_new, 'AND r.pending_to_schools = 0 THEN', 'AND r.pending_to_schools = 0 AND r.paid_to_schools = 0 THEN');
  v_new := replace(v_new, 'pending_to_schools = pending_to_schools + r.pending_to_schools',
    'pending_to_schools = pending_to_schools + r.pending_to_schools, paid_to_schools = paid_to_schools + r.paid_to_schools');
  IF v_new = v_def OR position('r.paid_to_schools = 0' IN v_new) = 0
     OR position('paid_to_schools = paid_to_schools + r.paid_to_schools' IN v_new) = 0 THEN
    RAISE EXCEPTION '092: no se pudo actualizar business_totals_verify';
  END IF;
  EXECUTE v_new;
END $$;

-- Tarjetas de Balances + escuelas
CREATE OR REPLACE FUNCTION public.admin_balances_summary()
RETURNS json LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE t record;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'No autorizado' USING ERRCODE = 'WL003';
  END IF;
  SELECT sum(collected) AS collected, sum(spent_net) AS spent_net, sum(in_wallets) AS in_wallets,
         sum(played) AS played, sum(commission) AS commission,
         sum(pending_to_venues) AS pending_to_venues, sum(paid_to_venues) AS paid_to_venues,
         sum(pending_to_trainers) AS pending_to_trainers, sum(paid_to_trainers) AS paid_to_trainers,
         sum(pending_to_schools) AS pending_to_schools, sum(paid_to_schools) AS paid_to_schools
    INTO t
    FROM public.business_totals_shards;
  RETURN json_build_object(
    'collected',           t.collected,
    'inWallets',           t.in_wallets,
    'spentPlayed',         t.played,
    'spentNotPlayed',      t.spent_net - t.played,
    'commission',          t.commission,
    'paidToVenues',        t.paid_to_venues,
    'pendingToVenues',     t.pending_to_venues,
    'requestedByVenues',   coalesce((SELECT sum(amount) FROM public.venue_payout_requests WHERE status = 'PENDING'), 0),
    'paidToTrainers',      t.paid_to_trainers,
    'pendingToTrainers',   t.pending_to_trainers,
    'requestedByTrainers', coalesce((SELECT sum(amount) FROM public.trainer_payout_requests WHERE status = 'PENDING'), 0),
    'paidToSchools',       t.paid_to_schools,
    'pendingToSchools',    t.pending_to_schools,
    'requestedBySchools',  coalesce((SELECT sum(amount) FROM public.school_payout_requests WHERE status = 'PENDING'), 0),
    'balanced',            t.collected = t.in_wallets + t.spent_net
  );
END;
$$;

-- Indicador de la pestaña: solicitudes pendientes de complejos + entrenadores + escuelas
CREATE OR REPLACE FUNCTION public.admin_payout_pending_count()
RETURNS int LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'No autorizado' USING ERRCODE = 'WL003';
  END IF;
  RETURN (SELECT count(*)::int FROM public.venue_payout_requests WHERE status = 'PENDING')
       + (SELECT count(*)::int FROM public.trainer_payout_requests WHERE status = 'PENDING')
       + (SELECT count(*)::int FROM public.school_payout_requests WHERE status = 'PENDING');
END;
$$;

-- ------------------------------------------------------------
-- 3. Billetera y pagos de la escuela (paralelo a 069)
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.school_balance_info(p_school uuid, OUT balance bigint, OUT reserved bigint, OUT available bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT x.b, x.r, x.b - x.r FROM (
    SELECT coalesce((SELECT sum(amount) FROM public.school_ledger WHERE school_id = p_school), 0)::bigint AS b,
           coalesce((SELECT sum(amount) FROM public.school_payout_requests
                      WHERE school_id = p_school AND status = 'PENDING'), 0)::bigint AS r
  ) x;
$$;

CREATE OR REPLACE FUNCTION public.lock_school_payouts(p_school uuid)
RETURNS void LANGUAGE sql AS $$
  SELECT pg_advisory_xact_lock(hashtextextended('school-payout:' || p_school::text, 0));
$$;

-- Un administrador de la escuela solicita el pago: todo lo disponible (p_amount NULL) o un monto (Req. 12.2)
CREATE OR REPLACE FUNCTION public.request_school_payout(p_school uuid, p_amount bigint DEFAULT NULL)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_info   record;
  v_amount bigint;
  v_id     uuid;
BEGIN
  IF public.my_school_kind(p_school) IS DISTINCT FROM 'ADMIN' THEN
    RAISE EXCEPTION 'Solo un administrador de la escuela puede solicitar el pago' USING ERRCODE = 'WL003';
  END IF;
  PERFORM public.lock_school_payouts(p_school);
  IF EXISTS (SELECT 1 FROM public.school_payout_requests WHERE school_id = p_school AND status = 'PENDING') THEN
    RAISE EXCEPTION 'La escuela ya tiene una solicitud de pago pendiente. Cuando se pague o se rechace, pueden pedir otra.'
      USING ERRCODE = 'WL004';
  END IF;
  SELECT * INTO v_info FROM public.school_balance_info(p_school);
  IF v_info.available <= 0 THEN
    RAISE EXCEPTION 'La escuela no tiene saldo disponible para cobrar' USING ERRCODE = 'WL004';
  END IF;
  v_amount := coalesce(p_amount, v_info.available);
  IF v_amount <= 0 THEN
    RAISE EXCEPTION 'El monto tiene que ser mayor que 0' USING ERRCODE = 'WL006';
  END IF;
  IF v_amount > v_info.available THEN
    RAISE EXCEPTION 'Pueden solicitar hasta % créditos', public.fmt_points(v_info.available) USING ERRCODE = 'WL006';
  END IF;
  INSERT INTO public.school_payout_requests (school_id, amount, requested_by)
  VALUES (p_school, v_amount, auth.uid()) RETURNING id INTO v_id;
  RETURN json_build_object('id', v_id, 'amount', v_amount);
END;
$$;

CREATE OR REPLACE FUNCTION public.reject_school_payout(p_request uuid, p_reason text)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.school_payout_requests%ROWTYPE;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Solo el administrador general puede rechazar solicitudes de pago' USING ERRCODE = 'WL003';
  END IF;
  IF char_length(btrim(coalesce(p_reason, ''))) NOT BETWEEN 3 AND 300 THEN
    RAISE EXCEPTION 'El motivo del rechazo es obligatorio (entre 3 y 300 caracteres)' USING ERRCODE = 'WL006';
  END IF;
  SELECT * INTO r FROM public.school_payout_requests WHERE id = p_request;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Solicitud no encontrada' USING ERRCODE = 'WL005';
  END IF;
  PERFORM public.lock_school_payouts(r.school_id);
  SELECT * INTO r FROM public.school_payout_requests WHERE id = p_request FOR UPDATE;
  IF r.status <> 'PENDING' THEN
    RAISE EXCEPTION 'Esa solicitud ya fue resuelta' USING ERRCODE = 'WL004';
  END IF;
  UPDATE public.school_payout_requests
     SET status = 'REJECTED', reject_reason = btrim(p_reason), resolved_by = auth.uid(), resolved_at = now()
   WHERE id = r.id;
  RETURN json_build_object('id', r.id, 'rejected', true);
END;
$$;

-- El admin general paga a una escuela: una solicitud (monto fijo) o por su cuenta (p_amount NULL = todo)
CREATE OR REPLACE FUNCTION public.pay_school(
  p_school uuid, p_amount bigint, p_request uuid, p_transfer_ref text, p_receipt_path text
)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_ref    text := NULLIF(btrim(p_transfer_ref), '');
  v_path   text := NULLIF(btrim(p_receipt_path), '');
  v_info   record;
  v_amount bigint;
  v_id     uuid;
  r        public.school_payout_requests%ROWTYPE;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Solo el administrador general puede registrar pagos a escuelas' USING ERRCODE = 'WL003';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.schools WHERE id = p_school) THEN
    RAISE EXCEPTION 'Escuela no encontrada' USING ERRCODE = 'WL005';
  END IF;
  IF v_ref IS NULL AND v_path IS NULL THEN
    RAISE EXCEPTION 'Cargá el número de transferencia o el comprobante' USING ERRCODE = 'WL006';
  END IF;
  IF v_path IS NOT NULL AND (split_part(v_path, '/', 1) <> 'schools' OR split_part(v_path, '/', 2) <> p_school::text) THEN
    RAISE EXCEPTION 'El comprobante no corresponde a esta escuela' USING ERRCODE = 'WL006';
  END IF;

  PERFORM public.lock_school_payouts(p_school);
  SELECT * INTO v_info FROM public.school_balance_info(p_school);
  IF p_request IS NOT NULL THEN
    SELECT * INTO r FROM public.school_payout_requests WHERE id = p_request FOR UPDATE;
    IF NOT FOUND OR r.school_id <> p_school THEN
      RAISE EXCEPTION 'Solicitud no encontrada para esta escuela' USING ERRCODE = 'WL005';
    END IF;
    IF r.status <> 'PENDING' THEN
      RAISE EXCEPTION 'Esa solicitud ya fue resuelta' USING ERRCODE = 'WL004';
    END IF;
    v_amount := r.amount;
    IF v_amount > v_info.balance THEN
      RAISE EXCEPTION 'La escuela ya no tiene ese saldo' USING ERRCODE = 'WL004';
    END IF;
  ELSE
    IF v_info.available <= 0 THEN
      RAISE EXCEPTION 'La escuela no tiene saldo disponible para pagar%',
        CASE WHEN v_info.reserved > 0 THEN ' (lo que tiene ya está en una solicitud pendiente)' ELSE '' END
        USING ERRCODE = 'WL004';
    END IF;
    v_amount := coalesce(p_amount, v_info.available);
    IF v_amount <= 0 THEN
      RAISE EXCEPTION 'El monto tiene que ser mayor que 0' USING ERRCODE = 'WL006';
    END IF;
    IF v_amount > v_info.available THEN
      RAISE EXCEPTION 'Podés pagar hasta % créditos', public.fmt_points(v_info.available) USING ERRCODE = 'WL006';
    END IF;
  END IF;

  INSERT INTO public.school_settlements (school_id, amount, transfer_ref, receipt_path, created_by)
  VALUES (p_school, v_amount, v_ref, v_path, auth.uid())
  RETURNING id INTO v_id;
  INSERT INTO public.school_ledger (school_id, kind, amount, settlement_id, detail)
  VALUES (p_school, 'SETTLEMENT', -v_amount, v_id,
          CASE WHEN p_request IS NOT NULL THEN 'Pago de la empresa (solicitado)' ELSE 'Pago de la empresa' END);
  IF p_request IS NOT NULL THEN
    UPDATE public.school_payout_requests
       SET status = 'PAID', settlement_id = v_id, resolved_by = auth.uid(), resolved_at = now()
     WHERE id = p_request;
  END IF;
  RETURN json_build_object('settlement_id', v_id, 'amount', v_amount);
END;
$$;

-- ------------------------------------------------------------
-- 4. Avisos: in-app al admin general (solicitud) y email a los administradores de la escuela
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.queue_school_admins_email(p_school uuid, p_kind text, p_data jsonb)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  INSERT INTO public.school_email_queue (kind, to_user, data)
  SELECT p_kind, m.user_id, p_data || jsonb_build_object('school', s.name, 'schoolId', s.id)
    FROM public.school_members m JOIN public.schools s ON s.id = m.school_id
   WHERE m.school_id = p_school AND m.kind = 'ADMIN';
$$;

CREATE OR REPLACE FUNCTION public.notify_school_payout_request()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_name text := (SELECT name FROM public.schools WHERE id = NEW.school_id);
BEGIN
  IF TG_OP = 'INSERT' AND NEW.status = 'PENDING' THEN
    PERFORM public.emit_trainer_notification('SCHOOL_PAYOUT_REQUESTED', 'Solicitud de pago: ' || coalesce(v_name, 'escuela'),
      'Pidió que le paguen ' || public.fmt_points(NEW.amount) || ' créditos ($' || public.fmt_points(NEW.amount)
        || ' ARS). Pagala o rechazala desde Créditos → Solicitudes de pago → Escuelas.', NULL,
      NULL, false, true, jsonb_build_object('requestId', NEW.id, 'schoolId', NEW.school_id, 'amount', NEW.amount),
      NULL, NULL);
  ELSIF TG_OP = 'UPDATE' AND NEW.status = 'REJECTED' AND OLD.status = 'PENDING' THEN
    PERFORM public.queue_school_admins_email(NEW.school_id, 'SCHOOL_PAYOUT_REJECTED',
      jsonb_build_object('amount', NEW.amount, 'reason', NEW.reject_reason));
  END IF;
  RETURN NULL;
END;
$$;
DROP TRIGGER IF EXISTS notify_school_payout_request ON public.school_payout_requests;
CREATE TRIGGER notify_school_payout_request AFTER INSERT OR UPDATE OF status ON public.school_payout_requests
  FOR EACH ROW EXECUTE FUNCTION public.notify_school_payout_request();

CREATE OR REPLACE FUNCTION public.notify_school_paid()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public.queue_school_admins_email(NEW.school_id, 'SCHOOL_PAYOUT_PAID',
    jsonb_build_object('amount', NEW.amount, 'transferRef', NEW.transfer_ref, 'hasReceipt', NEW.receipt_path IS NOT NULL));
  RETURN NULL;
END;
$$;
DROP TRIGGER IF EXISTS notify_school_paid ON public.school_settlements;
CREATE TRIGGER notify_school_paid AFTER INSERT ON public.school_settlements
  FOR EACH ROW EXECUTE FUNCTION public.notify_school_paid();

-- Billetera de la escuela (Req. 12.1): sus administradores la ven sin comisión; el admin general, con comisión
CREATE OR REPLACE FUNCTION public.school_wallet(
  p_school uuid, p_from text DEFAULT NULL, p_to text DEFAULT NULL, p_kind text DEFAULT 'ALL',
  p_page int DEFAULT 1, p_size int DEFAULT 20
)
RETURNS json LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_admin boolean := public.is_admin();
  v_from  timestamptz := public.ar_day_start(p_from);
  v_to    timestamptz := public.ar_day_start(p_to) + interval '1 day';
  v_size  int := least(greatest(coalesce(p_size, 20), 1), 100);
  v_page  int := greatest(coalesce(p_page, 1), 1);
  v_info  record;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.schools WHERE id = p_school)
     OR NOT (v_admin OR public.my_school_kind(p_school) = 'ADMIN') THEN
    RAISE EXCEPTION 'No autorizado' USING ERRCODE = 'WL003';
  END IF;
  SELECT * INTO v_info FROM public.school_balance_info(p_school);
  RETURN (
    WITH f AS (
      SELECT l.* FROM public.school_ledger l
       WHERE l.school_id = p_school
         AND (v_from IS NULL OR l.created_at >= v_from)
         AND (v_to   IS NULL OR l.created_at <  v_to)
         AND (coalesce(p_kind, 'ALL') = 'ALL' OR l.kind::text = p_kind)
    )
    SELECT json_build_object(
      'schoolId',  p_school,
      'pending',   v_info.balance,
      'reserved',  v_info.reserved,
      'available', v_info.available,
      'canRequest', coalesce(public.my_school_kind(p_school) = 'ADMIN', false),
      'thisMonth', coalesce((SELECT sum(amount) FROM public.school_ledger
                              WHERE school_id = p_school AND kind = 'FEE_CREDIT'
                                AND public.ar_month(created_at) = public.ar_month(now())), 0),
      'pendingRequest', (SELECT json_build_object('id', q.id, 'amount', q.amount, 'requestedAt', q.requested_at)
                           FROM public.school_payout_requests q WHERE q.school_id = p_school AND q.status = 'PENDING'),
      'requests', coalesce((
        SELECT json_agg(json_build_object('id', q.id, 'amount', q.amount, 'status', q.status, 'requestedAt', q.requested_at,
                                          'resolvedAt', q.resolved_at, 'rejectReason', q.reject_reason) ORDER BY q.requested_at DESC)
          FROM (SELECT * FROM public.school_payout_requests WHERE school_id = p_school ORDER BY requested_at DESC LIMIT 10) q
      ), '[]'::json),
      'total',  (SELECT count(*) FROM f),
      'sumIn',  coalesce((SELECT sum(amount) FILTER (WHERE amount > 0) FROM f), 0),
      'sumOut', coalesce((SELECT -sum(amount) FILTER (WHERE amount < 0) FROM f), 0),
      'sumNet', coalesce((SELECT sum(amount) FROM f), 0),
      'items',  coalesce((
        SELECT json_agg(json_build_object(
                 'id', x.id, 'kind', x.kind, 'amount', x.amount, 'detail', x.detail, 'createdAt', x.created_at,
                 'commission', CASE WHEN v_admin THEN x.commission END,
                 'transferRef', s.transfer_ref, 'receiptPath', s.receipt_path) ORDER BY x.created_at DESC)
          FROM (SELECT * FROM f ORDER BY created_at DESC, id LIMIT v_size OFFSET (v_page - 1) * v_size) x
          LEFT JOIN public.school_settlements s ON s.id = x.settlement_id
      ), '[]'::json)
    )
  );
END;
$$;

-- Admin general: saldo por escuela, las que más hay que pagar primero
CREATE OR REPLACE FUNCTION public.admin_school_balances(p_school uuid DEFAULT NULL, p_page int DEFAULT 1, p_size int DEFAULT 20)
RETURNS json LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_size int := least(greatest(coalesce(p_size, 20), 1), 100);
  v_page int := greatest(coalesce(p_page, 1), 1);
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'No autorizado' USING ERRCODE = 'WL003';
  END IF;
  RETURN (
    WITH l AS (
      SELECT school_id, sum(amount)::bigint AS balance,
             coalesce(sum(amount) FILTER (WHERE kind = 'FEE_CREDIT'), 0)::bigint AS earned,
             coalesce(sum(commission), 0)::bigint AS commission
        FROM public.school_ledger WHERE p_school IS NULL OR school_id = p_school GROUP BY school_id
    ), r AS (
      SELECT school_id, sum(amount)::bigint AS reserved FROM public.school_payout_requests
       WHERE status = 'PENDING' AND (p_school IS NULL OR school_id = p_school) GROUP BY school_id
    ), b AS (
      SELECT l.school_id, s.name AS school_name, l.balance, l.earned, l.commission,
             coalesce(r.reserved, 0) AS reserved, l.balance - coalesce(r.reserved, 0) AS available
        FROM l JOIN public.schools s ON s.id = l.school_id LEFT JOIN r ON r.school_id = l.school_id
    )
    SELECT json_build_object(
      'total', (SELECT count(*) FROM b),
      'totals', (SELECT json_build_object('balance', coalesce(sum(balance), 0), 'reserved', coalesce(sum(reserved), 0),
                                          'available', coalesce(sum(available), 0), 'commission', coalesce(sum(commission), 0)) FROM b),
      'items', coalesce((
        SELECT json_agg(json_build_object(
                 'schoolId', x.school_id, 'schoolName', x.school_name, 'balance', x.balance, 'reserved', x.reserved,
                 'available', x.available, 'earned', x.earned, 'commission', x.commission,
                 'lastPaidAt', (SELECT max(s.created_at) FROM public.school_settlements s WHERE s.school_id = x.school_id))
               ORDER BY x.available DESC, x.school_name)
          FROM (SELECT * FROM b ORDER BY available DESC, school_name, school_id LIMIT v_size OFFSET (v_page - 1) * v_size) x
      ), '[]'::json)
    )
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_school_payout_requests(p_school uuid DEFAULT NULL)
RETURNS json LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'No autorizado' USING ERRCODE = 'WL003';
  END IF;
  RETURN coalesce((
    SELECT json_agg(json_build_object('id', q.id, 'schoolId', q.school_id, 'schoolName', s.name,
                                      'requestedBy', public.person_name(q.requested_by),
                                      'amount', q.amount, 'requestedAt', q.requested_at) ORDER BY q.requested_at)
      FROM public.school_payout_requests q JOIN public.schools s ON s.id = q.school_id
     WHERE q.status = 'PENDING' AND (p_school IS NULL OR q.school_id = p_school)
  ), '[]'::json);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_school_payments(
  p_school uuid DEFAULT NULL, p_from text DEFAULT NULL, p_to text DEFAULT NULL, p_search text DEFAULT NULL,
  p_page int DEFAULT 1, p_size int DEFAULT 20
)
RETURNS json LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_from   timestamptz := public.ar_day_start(p_from);
  v_to     timestamptz := public.ar_day_start(p_to) + interval '1 day';
  v_size   int := least(greatest(coalesce(p_size, 20), 1), 100);
  v_page   int := greatest(coalesce(p_page, 1), 1);
  v_search text := nullif(btrim(left(coalesce(p_search, ''), 120)), '');
  v_like   text;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'No autorizado' USING ERRCODE = 'WL003';
  END IF;
  IF v_search IS NOT NULL THEN
    v_like := '%' || replace(replace(replace(v_search, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  END IF;
  RETURN (
    WITH f AS (
      SELECT s.* FROM public.school_settlements s
       WHERE (p_school IS NULL OR s.school_id = p_school)
         AND (v_from IS NULL OR s.created_at >= v_from)
         AND (v_to   IS NULL OR s.created_at <  v_to)
         AND (v_like IS NULL OR s.transfer_ref ILIKE v_like)
    )
    SELECT json_build_object(
      'total', (SELECT count(*) FROM f),
      'sumAmount', coalesce((SELECT sum(amount) FROM f), 0),
      'items', coalesce((
        SELECT json_agg(json_build_object(
                 'id', x.id, 'schoolId', x.school_id, 'schoolName', sc.name, 'amount', x.amount,
                 'paidAt', x.created_at, 'transferRef', x.transfer_ref, 'receiptPath', x.receipt_path,
                 'requested', EXISTS (SELECT 1 FROM public.school_payout_requests q WHERE q.settlement_id = x.id))
               ORDER BY x.created_at DESC, x.id)
          FROM (SELECT * FROM f ORDER BY created_at DESC, id LIMIT v_size OFFSET (v_page - 1) * v_size) x
          JOIN public.schools sc ON sc.id = x.school_id
      ), '[]'::json)
    )
  );
END;
$$;

-- ------------------------------------------------------------
-- 5. Historial global de créditos (081/082) + pagos a escuelas
-- ------------------------------------------------------------
DO $$
DECLARE
  v_def text := pg_get_functiondef('public.admin_wallet_history(text, text, text, uuid, uuid, int, int)'::regprocedure);
  v_new text;
BEGIN
  -- regexp: tolera saltos de línea \n o \r\n entre el bloque de entrenadores y el filtro
  v_new := regexp_replace(v_def,
    'JOIN public\.profiles tp ON tp\.id = ts\.trainer_id\s*\), f AS \(',
    'JOIN public.profiles tp ON tp.id = ts.trainer_id
      UNION ALL
      SELECT ss.id, ''SCHOOL_SETTLEMENT'', -ss.amount, ss.created_at, NULL,
             ''Pago a escuela '' || sc.name,
             NULL, NULL, ss.transfer_ref, ss.receipt_path
        FROM public.school_settlements ss
        JOIN public.schools sc ON sc.id = ss.school_id
    ), f AS (');
  IF v_new = v_def THEN
    RAISE EXCEPTION '092: no se encontró el bloque de entrenadores en admin_wallet_history';
  END IF;
  EXECUTE v_new;
END;
$$;

-- ------------------------------------------------------------
-- 6. Estadísticas (Req. 13). p_school = una escuela (sus administradores o el admin general);
--    NULL = todas (solo el admin general). Rangos cortados a medianoche AR, como get_trainer_stats.
--    Ingresos por día de PAGO (la cuota se acredita al pagarse, F17). Asistencia por fecha de clase.
--    Alumnos, lista de espera y cuotas al día: foto de hoy (no dependen del período).
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_school_stats(
  p_school uuid DEFAULT NULL, p_range text DEFAULT 'month', p_from text DEFAULT NULL, p_to text DEFAULT NULL
)
RETURNS json LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_admin boolean := public.is_admin();
  v_today text := to_char(now() AT TIME ZONE 'America/Argentina/Buenos_Aires', 'YYYY-MM-DD');
  v_start timestamptz;
  v_end   timestamptz;
  v_d0    date;
  v_d1    date;
BEGIN
  IF p_school IS NULL THEN
    IF NOT v_admin THEN RAISE EXCEPTION 'No autorizado' USING ERRCODE = '42501'; END IF;
  ELSE
    PERFORM public.require_school_admin(p_school);
  END IF;

  CASE coalesce(p_range, 'month')
    WHEN 'today'     THEN v_start := public.ar_midnight_utc(v_today); v_end := v_start + interval '1 day';
    WHEN 'yesterday' THEN v_start := public.ar_midnight_utc(v_today) - interval '1 day'; v_end := public.ar_midnight_utc(v_today);
    WHEN 'week'      THEN v_start := public.ar_midnight_utc(v_today) - interval '6 days'; v_end := public.ar_midnight_utc(v_today) + interval '1 day';
    WHEN 'custom'    THEN
      IF p_from IS NULL OR p_to IS NULL THEN
        RAISE EXCEPTION 'Elegí las fechas del período' USING ERRCODE = 'SC002';
      END IF;
      v_start := public.ar_midnight_utc(p_from); v_end := public.ar_midnight_utc(p_to) + interval '1 day';
    WHEN 'all'       THEN v_start := NULL; v_end := NULL;
    ELSE                  v_start := public.ar_midnight_utc(v_today) - interval '29 days'; v_end := public.ar_midnight_utc(v_today) + interval '1 day';
  END CASE;
  -- Días AR del período para la asistencia (las clases tienen fecha, no instante)
  v_d0 := CASE WHEN v_start IS NULL THEN NULL ELSE (v_start AT TIME ZONE 'America/Argentina/Buenos_Aires')::date END;
  v_d1 := CASE WHEN v_end   IS NULL THEN NULL ELSE (v_end   AT TIME ZONE 'America/Argentina/Buenos_Aires')::date END;

  RETURN (
    WITH sch AS (
      SELECT id, name FROM public.schools WHERE p_school IS NULL OR id = p_school
    ), enr AS (
      SELECT e.* FROM public.school_enrollments e JOIN sch ON sch.id = e.school_id
    ), overdue AS (   -- inscripciones activas con alguna cuota vencida
      SELECT DISTINCT f.enrollment_id FROM public.school_fees f JOIN enr e ON e.id = f.enrollment_id
       WHERE f.status = 'OVERDUE' AND e.status = 'ACTIVE'
    ), cur AS (       -- cuotas del mes en curso (hora AR)
      SELECT f.* FROM public.school_fees f JOIN sch ON sch.id = f.school_id
       WHERE f.period = date_trunc('month', (now() AT TIME ZONE 'America/Argentina/Buenos_Aires'))::date
         AND f.status <> 'VOID'
    ), money AS (     -- ingresos: cuotas acreditadas en el período (día de pago)
      SELECT l.school_id, l.amount, l.commission, l.created_at, f.division_id
        FROM public.school_ledger l JOIN sch ON sch.id = l.school_id
        LEFT JOIN public.school_fees f ON f.id = l.school_fee_id
       WHERE l.kind = 'FEE_CREDIT'
         AND (v_start IS NULL OR (l.created_at >= v_start AND l.created_at < v_end))
    ), att AS (       -- asistencia tomada en clases del período (las suspendidas no cuentan)
      SELECT d.school_id, c.division_id, a.status
        FROM public.school_attendance a
        JOIN public.school_classes c ON c.id = a.class_id AND c.status = 'NORMAL'
        JOIN public.school_divisions d ON d.id = c.division_id
        JOIN sch ON sch.id = d.school_id
       WHERE (v_d0 IS NULL OR (c.class_date >= v_d0 AND c.class_date < v_d1))
    ), cls AS (
      SELECT c.division_id, count(*) AS n
        FROM public.school_classes c JOIN public.school_divisions d ON d.id = c.division_id JOIN sch ON sch.id = d.school_id
       WHERE c.status = 'NORMAL' AND EXISTS (SELECT 1 FROM public.school_attendance a WHERE a.class_id = c.id)
         AND (v_d0 IS NULL OR (c.class_date >= v_d0 AND c.class_date < v_d1))
       GROUP BY c.division_id
    )
    SELECT json_build_object(
      'totals', json_build_object(
        'schools',       (SELECT count(*) FROM sch),
        'active',        (SELECT count(*) FROM enr WHERE status = 'ACTIVE'),
        'waitlist',      (SELECT count(*) FROM enr WHERE status = 'WAITLIST'),
        'pending',       (SELECT count(*) FROM enr WHERE status = 'PENDING'),
        'droppedTotal',  (SELECT count(*) FROM enr WHERE status = 'DROPPED'),
        'approved',      (SELECT count(*) FROM enr WHERE status IN ('ACTIVE', 'DROPPED') AND decided_at IS NOT NULL
                            AND (v_start IS NULL OR (decided_at >= v_start AND decided_at < v_end))),
        'dropped',       (SELECT count(*) FROM enr WHERE status = 'DROPPED' AND ended_at IS NOT NULL
                            AND (v_start IS NULL OR (ended_at >= v_start AND ended_at < v_end))),
        'notUpToDate',   (SELECT count(*) FROM overdue),
        'upToDate',      (SELECT count(*) FROM enr WHERE status = 'ACTIVE') - (SELECT count(*) FROM overdue),
        'feesPaid',      (SELECT count(*) FROM cur WHERE status = 'PAID'),
        'feesPending',   (SELECT count(*) FROM cur WHERE status = 'PENDING'),
        'feesOverdue',   (SELECT count(*) FROM public.school_fees f JOIN sch ON sch.id = f.school_id WHERE f.status = 'OVERDUE'),
        'attendanceRate', (SELECT CASE WHEN count(*) = 0 THEN NULL
                                       ELSE round(100.0 * count(*) FILTER (WHERE status = 'PRESENT') / count(*), 1) END FROM att),
        'classes',       (SELECT coalesce(sum(n), 0) FROM cls),
        'earned',        (SELECT coalesce(sum(amount), 0) FROM money),
        'commission',    CASE WHEN v_admin THEN (SELECT coalesce(sum(commission), 0) FROM money) END,
        'revenue',       CASE WHEN v_admin THEN (SELECT coalesce(sum(amount + commission), 0) FROM money) END),
      'byDivision', CASE WHEN p_school IS NOT NULL THEN coalesce((
        SELECT json_agg(json_build_object(
                 'divisionId', d.id, 'name', d.name, 'isActive', d.is_active, 'capacity', d.capacity,
                 'active',   (SELECT count(*) FROM enr e WHERE e.division_id = d.id AND e.status = 'ACTIVE'),
                 'waitlist', (SELECT count(*) FROM enr e WHERE coalesce(e.division_id, e.requested_division_id) = d.id AND e.status = 'WAITLIST'),
                 'notUpToDate', (SELECT count(*) FROM overdue o JOIN enr e ON e.id = o.enrollment_id WHERE e.division_id = d.id),
                 'classes',  coalesce((SELECT n FROM cls WHERE cls.division_id = d.id), 0),
                 'attendanceRate', (SELECT CASE WHEN count(*) = 0 THEN NULL
                                                ELSE round(100.0 * count(*) FILTER (WHERE status = 'PRESENT') / count(*), 1) END
                                      FROM att WHERE att.division_id = d.id),
                 'earned',   (SELECT coalesce(sum(amount), 0) FROM money m WHERE m.division_id = d.id))
               ORDER BY d.is_active DESC, d.name)
          FROM public.school_divisions d WHERE d.school_id = p_school
      ), '[]'::json) END,
      'bySchool', CASE WHEN p_school IS NULL THEN coalesce((
        SELECT json_agg(json_build_object(
                 'schoolId', s.id, 'name', s.name,
                 'active',   (SELECT count(*) FROM enr e WHERE e.school_id = s.id AND e.status = 'ACTIVE'),
                 'waitlist', (SELECT count(*) FROM enr e WHERE e.school_id = s.id AND e.status = 'WAITLIST'),
                 'notUpToDate', (SELECT count(*) FROM overdue o JOIN enr e ON e.id = o.enrollment_id WHERE e.school_id = s.id),
                 'earned',     (SELECT coalesce(sum(amount), 0) FROM money m WHERE m.school_id = s.id),
                 'commission', (SELECT coalesce(sum(commission), 0) FROM money m WHERE m.school_id = s.id))
               ORDER BY s.name)
          FROM sch s
      ), '[]'::json) END,
      'byDay', coalesce((
        SELECT json_agg(json_build_object('date', z.d, 'earned', z.s) ORDER BY z.d)
          FROM (SELECT to_char(created_at AT TIME ZONE 'America/Argentina/Buenos_Aires', 'YYYY-MM-DD') AS d, sum(amount) AS s
                  FROM money GROUP BY 1) z
      ), '[]'::json)
    )
  );
END;
$$;

-- Admin general (Req. 13.2): listado de alumnos de todas las escuelas, con escuela, división, estado y si está al día.
-- p_status: ACTIVE | DROPPED | ALL (ALL = activos + bajas). p_debt: ALL | UP_TO_DATE | OVERDUE (solo activos).
CREATE OR REPLACE FUNCTION public.admin_school_students(
  p_school uuid DEFAULT NULL, p_status text DEFAULT 'ACTIVE', p_debt text DEFAULT 'ALL', p_search text DEFAULT NULL,
  p_page int DEFAULT 1, p_size int DEFAULT 20
)
RETURNS json LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_size   int := least(greatest(coalesce(p_size, 20), 1), 100);
  v_page   int := greatest(coalesce(p_page, 1), 1);
  v_status text := coalesce(p_status, 'ACTIVE');
  v_debt   text := coalesce(p_debt, 'ALL');
  v_search text := nullif(btrim(left(coalesce(p_search, ''), 80)), '');
  v_like   text;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'No autorizado' USING ERRCODE = 'WL003';
  END IF;
  IF v_search IS NOT NULL THEN
    v_like := '%' || replace(replace(replace(v_search, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  END IF;
  RETURN (
    WITH b AS (
      SELECT e.id, e.status, e.decided_at, e.ended_at, e.school_id, sc.name AS school_name,
             d.name AS division_name, st.first_name, st.last_name, st.dni, st.birth_date, st.guardian_id,
             EXISTS (SELECT 1 FROM public.school_fees f WHERE f.enrollment_id = e.id AND f.status = 'OVERDUE') AS has_overdue
        FROM public.school_enrollments e
        JOIN public.students st ON st.id = e.student_id
        JOIN public.schools sc ON sc.id = e.school_id
        LEFT JOIN public.school_divisions d ON d.id = e.division_id
       WHERE e.status IN ('ACTIVE', 'DROPPED')
         AND (p_school IS NULL OR e.school_id = p_school)
         AND (v_like IS NULL OR (st.first_name || ' ' || st.last_name) ILIKE v_like OR st.dni LIKE v_like)
    ), f AS (
      SELECT * FROM b
       WHERE (v_status = 'ALL' OR status::text = v_status)
         AND (v_debt = 'ALL' OR (status = 'ACTIVE' AND has_overdue = (v_debt = 'OVERDUE')))
    )
    SELECT json_build_object(
      'total',  (SELECT count(*) FROM f),
      'counts', json_build_object(
        'active',     (SELECT count(*) FROM b WHERE status = 'ACTIVE'),
        'dropped',    (SELECT count(*) FROM b WHERE status = 'DROPPED'),
        'upToDate',   (SELECT count(*) FROM b WHERE status = 'ACTIVE' AND NOT has_overdue),
        'notUpToDate', (SELECT count(*) FROM b WHERE status = 'ACTIVE' AND has_overdue)),
      'items', coalesce((
        SELECT json_agg(json_build_object(
                 'enrollmentId', x.id, 'status', x.status, 'schoolId', x.school_id, 'schoolName', x.school_name,
                 'divisionName', x.division_name, 'studentName', btrim(x.first_name || ' ' || x.last_name),
                 'dni', x.dni, 'age', public.age_years(x.birth_date), 'guardianName', public.person_name(x.guardian_id),
                 'since', x.decided_at, 'endedAt', x.ended_at, 'upToDate', NOT x.has_overdue)
               ORDER BY x.last_name, x.first_name, x.id)
          FROM (SELECT * FROM f ORDER BY last_name, first_name, id LIMIT v_size OFFSET (v_page - 1) * v_size) x
      ), '[]'::json)
    )
  );
END;
$$;

-- ------------------------------------------------------------
-- 7. Permisos
-- ------------------------------------------------------------
REVOKE ALL ON FUNCTION public.bt_school_settlements_trg()            FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.business_totals_verify()               FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.school_balance_info(uuid)              FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.lock_school_payouts(uuid)              FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.queue_school_admins_email(uuid, text, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.notify_school_payout_request()         FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.notify_school_paid()                   FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.can_read_school_receipt(text)          FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_read_school_receipt(text)       TO authenticated;

DO $$
DECLARE f text;
BEGIN
  FOREACH f IN ARRAY ARRAY[
    'admin_balances_summary()',
    'admin_payout_pending_count()',
    'admin_wallet_history(text, text, text, uuid, uuid, int, int)',
    'request_school_payout(uuid, bigint)',
    'reject_school_payout(uuid, text)',
    'pay_school(uuid, bigint, uuid, text, text)',
    'school_wallet(uuid, text, text, text, int, int)',
    'admin_school_balances(uuid, int, int)',
    'admin_school_payout_requests(uuid)',
    'admin_school_payments(uuid, text, text, text, int, int)',
    'get_school_stats(uuid, text, text, text)',
    'admin_school_students(uuid, text, text, text, int, int)'
  ] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION public.%s FROM PUBLIC, anon', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION public.%s TO authenticated', f);
  END LOOP;
END $$;

-- Carga de los totales nuevos (la tabla de pagos está vacía: no debería haber diferencia)
SELECT public.business_totals_verify();

NOTIFY pgrst, 'reload schema';
