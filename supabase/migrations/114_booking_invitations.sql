-- ============================================================
-- 114_booking_invitations.sql
-- Invitaciones a reservas (spec .kiro/specs/invitaciones-reserva).
--
-- El titular de una reserva única y PAGADA invita jugadores por email o por
-- link. Todo el acceso pasa por RPC security definer; las tablas quedan con
-- RLS activo, sin políticas y sin privilegios directos. No se toca el RLS de
-- `bookings` ni se agregan columnas a `bookings`.
--
-- Este archivo crece por secciones numeradas:
--   1. Tablas, índices y RLS cerrado                    (tarea 1.1)
--   2. Funciones internas (sin EXECUTE para la API)     (tarea 1.1)
--   3. Triggers                                         (tarea 1.2)
--   4. RPC del titular                                  (tarea 1.3)
--   5. RPC del invitado y del link                      (tarea 1.4)
--   6. Punto azul, administración y cierre de permisos  (tarea 1.5)
--
-- Códigos de error propios (ERRCODE), todos con mensaje en español:
--   IV001 No tenés permiso para invitar a esta reserva
--   IV002 Ya no se puede invitar a esta reserva
--   IV003 No quedan lugares disponibles
--   IV004 El turno ya empezó
--   IV005 Llegaste al máximo de 50 invitaciones por reserva
--   IV006 Esa persona ya está invitada
--   IV007 Ingresá un email válido
--   IV008 No podés invitarte a vos mismo
--   IV009 No encontramos esa invitación
--   IV010 Este link ya no está disponible
--   IV011 Esta es tu propia reserva
--   IV012 Ya no podés sumarte a esta reserva
--   IV013 Pagá la reserva para poder invitar jugadores
--   IV014 Esta reserva ya no está disponible
--   IV015 Pedile al organizador que te invite de nuevo
-- ============================================================


-- ============================================================
-- 1. TABLAS, ÍNDICES Y RLS CERRADO
-- ============================================================

CREATE TABLE public.booking_invitations (
  id              uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id      uuid        NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
  invitee_email   text,                                   -- normalizado; null en las de link
  invitee_user_id uuid        REFERENCES public.profiles(id),  -- null hasta que la persona responde (email)
  source          text        NOT NULL CHECK (source IN ('EMAIL', 'LINK')),
  status          text        NOT NULL DEFAULT 'PENDING'
                  CHECK (status IN ('PENDING', 'ACCEPTED', 'DECLINED', 'LEFT', 'REVOKED')),
  revoked_reason  text        CHECK (revoked_reason IN ('OWNER', 'BOOKING_CANCELLED')),
  notified_at     timestamptz NOT NULL DEFAULT clock_timestamp(),  -- último evento que el invitado debe ver (punto azul)
  responded_at    timestamptz,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT inv_has_target    CHECK (invitee_email IS NOT NULL OR invitee_user_id IS NOT NULL),
  CONSTRAINT inv_email_norm    CHECK (invitee_email IS NULL OR invitee_email = lower(btrim(invitee_email))),
  CONSTRAINT inv_link_has_user CHECK (source = 'EMAIL' OR invitee_user_id IS NOT NULL),
  CONSTRAINT inv_revoked_pair  CHECK ((status = 'REVOKED') = (revoked_reason IS NOT NULL))
);

-- Una fila por email y una por usuario dentro de cada reserva.
CREATE UNIQUE INDEX booking_invitations_booking_email_uq
  ON public.booking_invitations (booking_id, invitee_email)
  WHERE invitee_email IS NOT NULL;
CREATE UNIQUE INDEX booking_invitations_booking_user_uq
  ON public.booking_invitations (booking_id, invitee_user_id)
  WHERE invitee_user_id IS NOT NULL;
CREATE INDEX booking_invitations_user_idx
  ON public.booking_invitations (invitee_user_id)
  WHERE invitee_user_id IS NOT NULL;
CREATE INDEX booking_invitations_email_idx
  ON public.booking_invitations (invitee_email)
  WHERE invitee_user_id IS NULL;

-- Invitar por email busca el perfil por email exacto (sin distinguir mayúsculas).
CREATE INDEX IF NOT EXISTS profiles_email_lower_idx ON public.profiles (lower(email));

-- Un link activo por reserva (la clave primaria lo garantiza).
CREATE TABLE public.booking_invite_links (
  booking_id uuid        PRIMARY KEY REFERENCES public.bookings(id) ON DELETE CASCADE,
  token      text        NOT NULL UNIQUE CHECK (token ~ '^[0-9a-f]{64}$'),
  created_at timestamptz NOT NULL DEFAULT now(),
  rotated_at timestamptz
);

-- Última vez que cada usuario abrió la pestaña Invitaciones.
CREATE TABLE public.booking_invitations_seen (
  user_id uuid        PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  seen_at timestamptz NOT NULL
);

-- RLS activo, sin políticas y sin privilegios directos: solo las RPC acceden.
ALTER TABLE public.booking_invitations      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.booking_invite_links     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.booking_invitations_seen ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.booking_invitations      FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.booking_invite_links     FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.booking_invitations_seen FROM PUBLIC, anon, authenticated;


-- ============================================================
-- 2. FUNCIONES INTERNAS
--    Las llaman las RPC y los triggers. Nadie las ejecuta por la API.
-- ============================================================

-- Email en minúsculas y sin espacios en los extremos.
CREATE OR REPLACE FUNCTION public.invitation_normalize_email(p_email text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT lower(btrim(p_email))
$$;

-- Formato válido: algo@dominio.tld, sin espacios, hasta 254 caracteres.
-- Espeja `isValidInviteEmail` de lib/invitations.ts.
CREATE OR REPLACE FUNCTION public.invitation_email_ok(p_email text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT coalesce(
    length(public.invitation_normalize_email(p_email)) <= 254
    AND public.invitation_normalize_email(p_email) ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$',
    false)
$$;

-- VENCIDA no se guarda: es una PENDING cuyo turno ya empezó (hora del servidor).
CREATE OR REPLACE FUNCTION public.invitation_effective_status(p_status text, p_start timestamptz)
RETURNS text
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT CASE
    WHEN p_status = 'PENDING' AND p_start <= public.server_now() THEN 'EXPIRED'
    ELSE p_status
  END
$$;

-- Bloquea la fila de la reserva. Primer paso de toda operación que escribe
-- invitaciones: serializa aceptaciones y evita carreras con la cancelación.
-- Si la reserva no existe devuelve una fila con id nulo.
CREATE OR REPLACE FUNCTION public.invitation_lock_booking(p_booking uuid)
RETURNS public.bookings
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  b public.bookings;
BEGIN
  SELECT * INTO b FROM public.bookings WHERE id = p_booking FOR UPDATE;
  RETURN b;
END;
$$;

-- 'OPEN'   = reserva elegible: única, CONFIRMED, PAID y sin empezar.
-- 'UNPAID' = única, CONFIRMED y sin empezar, pero con el pago pendiente.
-- 'CLOSED' = turno fijo, cancelada, completada, empezada o inexistente.
CREATE OR REPLACE FUNCTION public.invitation_booking_state(b public.bookings)
RETURNS text
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT CASE
    WHEN b.id IS NULL
      OR b.recurring_booking_id IS NOT NULL
      OR b.status <> 'CONFIRMED'
      OR b.start_datetime <= public.server_now() THEN 'CLOSED'
    WHEN b.payment_status <> 'PAID' THEN 'UNPAID'
    ELSE 'OPEN'
  END
$$;

CREATE OR REPLACE FUNCTION public.invitation_booking_open(b public.bookings)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT public.invitation_booking_state(b) = 'OPEN'
$$;

-- Email (en minúsculas) del usuario autenticado, desde profiles.
CREATE OR REPLACE FUNCTION public.invitation_my_email()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT lower(btrim(p.email)) FROM public.profiles p WHERE p.id = auth.uid()
$$;

-- Mi invitación en una reserva: por mi usuario o, si todavía no está
-- reclamada, por mi email. Si no hay, devuelve una fila con id nulo.
CREATE OR REPLACE FUNCTION public.invitation_find_mine(p_booking uuid)
RETURNS public.booking_invitations
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT i.*
    FROM public.booking_invitations i
   WHERE i.booking_id = p_booking
     AND (i.invitee_user_id = auth.uid()
          OR (i.invitee_user_id IS NULL
              AND i.invitee_email IS NOT NULL
              AND i.invitee_email = public.invitation_my_email()))
   ORDER BY (i.invitee_user_id = auth.uid()) DESC NULLS LAST
   LIMIT 1
$$;

-- ¿El usuario ya tiene otro turno (propio CONFIRMED o invitación ACCEPTED)
-- que se superpone con esta reserva? Instantes absolutos, intervalos
-- semiabiertos: dos turnos pegados no se superponen.
CREATE OR REPLACE FUNCTION public.invitation_overlap(p_user uuid, p_booking uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
      FROM public.bookings x, public.bookings b
     WHERE b.id = p_booking
       AND x.id <> b.id
       AND x.status = 'CONFIRMED'
       AND x.start_datetime < b.end_datetime
       AND x.end_datetime   > b.start_datetime
       AND (x.user_id = p_user
            OR EXISTS (
              SELECT 1 FROM public.booking_invitations i
               WHERE i.booking_id = x.id
                 AND i.status = 'ACCEPTED'
                 AND i.invitee_user_id = p_user))
  )
$$;

-- Núcleo compartido de aceptar (por id y por link). Devuelve el id de la
-- invitación aceptada. Bloquea la reserva, valida y crea o actualiza la fila.
-- El cupo lo decide el trigger de la sección 3 (IV003), no esta función.
-- Orden de chequeos:
--   reserva no disponible (IV014) → propia reserva (IV011) → turno empezado (IV004)
--   → revocada (IV012) → salió (IV015) → link sin lugar en la lista (IV010).
CREATE OR REPLACE FUNCTION public.invitation_accept_core(
  p_booking uuid,
  p_user    uuid,
  p_source  text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  b       public.bookings;
  v_email text;
  v_inv   public.booking_invitations;
  v_id    uuid;
BEGIN
  IF p_user IS NULL THEN
    RAISE EXCEPTION 'No autorizado' USING ERRCODE = '42501';
  END IF;
  IF p_source IS NULL OR p_source NOT IN ('EMAIL', 'LINK') THEN
    RAISE EXCEPTION 'Origen de invitación inválido' USING ERRCODE = '22023';
  END IF;

  b := public.invitation_lock_booking(p_booking);

  -- Cancelada, impaga, de turno fijo o inexistente: no está disponible.
  IF b.id IS NULL
     OR b.recurring_booking_id IS NOT NULL
     OR b.status IN ('CANCELLED', 'PENDING')
     OR b.payment_status <> 'PAID' THEN
    RAISE EXCEPTION 'Esta reserva ya no está disponible' USING ERRCODE = 'IV014';
  END IF;

  IF b.user_id = p_user THEN
    RAISE EXCEPTION 'Esta es tu propia reserva' USING ERRCODE = 'IV011';
  END IF;

  -- Turno empezado o ya completado (hora del servidor).
  IF b.status <> 'CONFIRMED' OR b.start_datetime <= public.server_now() THEN
    RAISE EXCEPTION 'El turno ya empezó' USING ERRCODE = 'IV004';
  END IF;

  SELECT lower(btrim(p.email)) INTO v_email FROM public.profiles p WHERE p.id = p_user;

  SELECT i.* INTO v_inv
    FROM public.booking_invitations i
   WHERE i.booking_id = p_booking
     AND (i.invitee_user_id = p_user
          OR (i.invitee_user_id IS NULL
              AND i.invitee_email IS NOT NULL
              AND i.invitee_email = v_email))
   ORDER BY (i.invitee_user_id = p_user) DESC NULLS LAST
   LIMIT 1;

  IF FOUND THEN
    IF v_inv.status = 'REVOKED' THEN
      RAISE EXCEPTION 'Ya no podés sumarte a esta reserva' USING ERRCODE = 'IV012';
    ELSIF v_inv.status = 'LEFT' THEN
      RAISE EXCEPTION 'Pedile al organizador que te invite de nuevo' USING ERRCODE = 'IV015';
    ELSIF v_inv.status = 'ACCEPTED' THEN
      RETURN v_inv.id;                                   -- idempotente
    END IF;

    -- PENDING o DECLINED → ACCEPTED, reclamando la fila si era por email.
    -- notified_at no se toca: aceptar es una acción propia (no enciende el punto azul).
    UPDATE public.booking_invitations
       SET status          = 'ACCEPTED',
           invitee_user_id = p_user,
           responded_at    = clock_timestamp(),
           updated_at      = now()
     WHERE id = v_inv.id;
    RETURN v_inv.id;
  END IF;

  -- Sin fila previa: solo se llega desde el link. Tope de 50 no revocadas.
  IF (SELECT count(*) FROM public.booking_invitations
       WHERE booking_id = p_booking AND status <> 'REVOKED') >= 50 THEN
    RAISE EXCEPTION 'Este link ya no está disponible' USING ERRCODE = 'IV010';
  END IF;

  INSERT INTO public.booking_invitations
    (booking_id, invitee_user_id, source, status, responded_at)
  VALUES
    (p_booking, p_user, p_source, 'ACCEPTED', clock_timestamp())
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;

-- Ninguna función interna se ejecuta por la API (PostgREST).
REVOKE ALL ON FUNCTION public.invitation_normalize_email(text)                   FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.invitation_email_ok(text)                          FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.invitation_effective_status(text, timestamptz)     FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.invitation_lock_booking(uuid)                      FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.invitation_booking_state(public.bookings)          FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.invitation_booking_open(public.bookings)           FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.invitation_my_email()                              FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.invitation_find_mine(uuid)                         FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.invitation_overlap(uuid, uuid)                     FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.invitation_accept_core(uuid, uuid, text)           FROM PUBLIC, anon, authenticated;

-- ============================================================
-- 3. TRIGGERS  (tarea 1.2)
-- ============================================================

-- 3.1 Cupo (5.1 a 5.7). Único lugar donde se decide si queda lugar.
--     Cuenta al titular como un lugar. capacity NULL = sin límite.
--     Bloquea la fila de la reserva (FOR UPDATE) para serializar aceptaciones:
--     en READ COMMITTED, la segunda transacción cuenta después de esperar el
--     bloqueo y ve al aceptado de la primera. No actúa sobre DELETE, así que
--     borrar filas (p. ej. al anonimizar una cuenta) libera lugares.
CREATE OR REPLACE FUNCTION public.booking_invitations_capacity_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_cap   int;
  v_taken int;
BEGIN
  -- Solo importa cuando la fila pasa a ACCEPTED (INSERT directo o cambio de estado).
  IF NEW.status <> 'ACCEPTED' OR (TG_OP = 'UPDATE' AND OLD.status = 'ACCEPTED') THEN
    RETURN NEW;
  END IF;

  SELECT f.capacity INTO v_cap
    FROM public.bookings b
    JOIN public.facilities f ON f.id = b.facility_id
   WHERE b.id = NEW.booking_id
     FOR UPDATE OF b;

  IF v_cap IS NULL THEN
    RETURN NEW;                                   -- sin límite
  END IF;

  SELECT 1 + count(*) INTO v_taken               -- 1 = el titular
    FROM public.booking_invitations
   WHERE booking_id = NEW.booking_id
     AND status = 'ACCEPTED'
     AND id <> NEW.id;

  IF v_taken >= v_cap THEN
    RAISE EXCEPTION 'No quedan lugares disponibles' USING ERRCODE = 'IV003';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS booking_invitations_capacity ON public.booking_invitations;
CREATE TRIGGER booking_invitations_capacity
  BEFORE INSERT OR UPDATE OF status ON public.booking_invitations
  FOR EACH ROW EXECUTE FUNCTION public.booking_invitations_capacity_guard();

-- 3.2 Revocar al cancelar la reserva (8.1, 8.2, 8.5). Único mecanismo para todos
--     los caminos de cancelación (cancel_booking, admin, cron, UPDATE directo).
--     Solo dos sentencias simples, sin validaciones ni datos de usuario: una
--     excepción acá bloquearía la cancelación de la reserva.
--     No choca con otros triggers de bookings: solo escribe en
--     booking_invitations y booking_invite_links, nunca en bookings (así no
--     redispara availability_changed ni guard_booking_payment); credit_venue_on_complete
--     solo actúa con status COMPLETED. El borrado en cascada de una reserva
--     no es un UPDATE de status, así que este trigger no interviene.
CREATE OR REPLACE FUNCTION public.revoke_invitations_on_cancel()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.booking_invitations
     SET status         = 'REVOKED',
         revoked_reason = 'BOOKING_CANCELLED',
         notified_at    = clock_timestamp(),
         updated_at     = now()
   WHERE booking_id = NEW.id
     AND status IN ('PENDING', 'ACCEPTED');

  DELETE FROM public.booking_invite_links WHERE booking_id = NEW.id;

  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS bookings_revoke_invitations ON public.bookings;
CREATE TRIGGER bookings_revoke_invitations
  AFTER UPDATE OF status ON public.bookings
  FOR EACH ROW
  WHEN (NEW.status = 'CANCELLED' AND OLD.status IS DISTINCT FROM 'CANCELLED')
  EXECUTE FUNCTION public.revoke_invitations_on_cancel();

-- 3.3 updated_at (set_updated_at() de la migración 002: trigger sin argumentos
--     que hace NEW.updated_at = now()).
DROP TRIGGER IF EXISTS booking_invitations_touch ON public.booking_invitations;
CREATE TRIGGER booking_invitations_touch
  BEFORE UPDATE ON public.booking_invitations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 3.4 Anonimizar la cuenta borra sus invitaciones (11.9, 11.10).
--     AGREGADO respecto del diseño original y CONFIRMADO por el dueño: las
--     invitaciones guardan emails de terceros escritos por el titular y
--     anonymize_account (109) promete borrar los datos personales.
--     anonymize_account hace un solo UPDATE de profiles que pone
--     is_active = false y email = 'eliminada-<12 hex>@deleted.invalid'
--     (mismo formato en la Edge Function delete-account); OLD.email todavía
--     tiene el email real. Se exige el sufijo @deleted.invalid para no borrar
--     nada cuando un admin solo desactiva una cuenta (ahí la persona conserva
--     su email y puede volver). Borrar filas ACCEPTED libera sus lugares y no
--     pasa por el trigger de cupo (solo actúa en INSERT/UPDATE).
CREATE OR REPLACE FUNCTION public.profiles_anonymize_invitations()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  DELETE FROM public.booking_invitations
   WHERE invitee_user_id = NEW.id
      OR (OLD.email IS NOT NULL AND invitee_email = lower(btrim(OLD.email)));

  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS profiles_anonymize_invitations ON public.profiles;
CREATE TRIGGER profiles_anonymize_invitations
  AFTER UPDATE OF is_active ON public.profiles
  FOR EACH ROW
  WHEN (OLD.is_active AND NOT NEW.is_active AND NEW.email LIKE '%@deleted.invalid')
  EXECUTE FUNCTION public.profiles_anonymize_invitations();

-- Las funciones de trigger no se ejecutan por la API.
REVOKE ALL ON FUNCTION public.booking_invitations_capacity_guard() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.revoke_invitations_on_cancel()       FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.profiles_anonymize_invitations()     FROM PUBLIC, anon, authenticated;

-- ============================================================
-- 4. RPC DEL TITULAR  (tarea 1.3)
--    Sin GRANT todavía: la tarea 1.5 cierra los permisos. Mientras tanto
--    cada función queda sin EXECUTE para PUBLIC y anon.
-- ============================================================

-- Chequeos comunes del titular, en este orden: dueño (IV001) → reserva
-- cerrada (IV002) → reserva impaga (IV013). Función interna.
CREATE OR REPLACE FUNCTION public.invitation_owner_check(b public.bookings)
RETURNS void
LANGUAGE plpgsql
STABLE
SET search_path = public
AS $$
DECLARE
  v_state text;
BEGIN
  IF b.id IS NULL OR b.user_id IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'No tenés permiso para invitar a esta reserva' USING ERRCODE = 'IV001';
  END IF;

  v_state := public.invitation_booking_state(b);
  IF v_state = 'CLOSED' THEN
    RAISE EXCEPTION 'Ya no se puede invitar a esta reserva' USING ERRCODE = 'IV002';
  ELSIF v_state = 'UNPAID' THEN
    RAISE EXCEPTION 'Pagá la reserva para poder invitar jugadores' USING ERRCODE = 'IV013';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.invitation_owner_check(public.bookings) FROM PUBLIC, anon, authenticated;


-- 4.1 Lista del titular. No escribe ni crea el link.
CREATE OR REPLACE FUNCTION public.booking_invitations_owner(p_booking uuid)
RETURNS json
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  b        public.bookings;
  v_state  text;
  v_cap    int;
  v_occ    int;
  v_link   text;
  v_list   json;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'No autorizado' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO b FROM public.bookings WHERE id = p_booking;
  IF NOT FOUND OR b.user_id IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'No tenés permiso para invitar a esta reserva' USING ERRCODE = 'IV001';
  END IF;

  v_state := public.invitation_booking_state(b);

  SELECT f.capacity INTO v_cap FROM public.facilities f WHERE f.id = b.facility_id;

  SELECT 1 + count(*) INTO v_occ                    -- 1 = el titular
    FROM public.booking_invitations i
   WHERE i.booking_id = b.id AND i.status = 'ACCEPTED';

  IF v_state = 'OPEN' THEN
    SELECT l.token INTO v_link FROM public.booking_invite_links l WHERE l.booking_id = b.id;
  END IF;

  SELECT coalesce(json_agg(json_build_object(
           'id',            i.id,
           'source',        i.source,
           'email',         CASE WHEN i.source = 'EMAIL' THEN i.invitee_email END,
           'name',          CASE WHEN i.invitee_user_id IS NOT NULL AND i.status <> 'PENDING'
                                 THEN public.person_name(i.invitee_user_id) END,
           'status',        public.invitation_effective_status(i.status, b.start_datetime),
           'revokedReason', i.revoked_reason,
           'respondedAt',   i.responded_at
         ) ORDER BY i.created_at DESC, i.id), '[]'::json)
    INTO v_list
    FROM public.booking_invitations i
   WHERE i.booking_id = b.id;

  RETURN json_build_object(
    'capacity',      v_cap,
    'occupied',      v_occ,
    'canInvite',     v_state = 'OPEN',
    'blockedReason', CASE v_state WHEN 'OPEN' THEN NULL ELSE v_state END,
    'link',          v_link,
    'invitations',   v_list
  );
END;
$$;

REVOKE ALL ON FUNCTION public.booking_invitations_owner(uuid) FROM PUBLIC, anon;


-- 4.2 Invitar por email. Crea o reactiva a PENDING sin duplicar filas.
--     La respuesta es { id } exista o no la cuenta de ese email.
CREATE OR REPLACE FUNCTION public.invite_booking_by_email(p_booking uuid, p_email text)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  b        public.bookings;
  v_email  text;
  v_target uuid;
  v_inv    public.booking_invitations;
  v_id     uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'No autorizado' USING ERRCODE = '42501';
  END IF;

  b := public.invitation_lock_booking(p_booking);
  PERFORM public.invitation_owner_check(b);                 -- IV001 → IV002 → IV013

  IF NOT public.invitation_email_ok(p_email) THEN
    RAISE EXCEPTION 'Ingresá un email válido' USING ERRCODE = 'IV007';
  END IF;
  v_email := public.invitation_normalize_email(p_email);

  SELECT p.id INTO v_target
    FROM public.profiles p
   WHERE lower(btrim(p.email)) = v_email
   LIMIT 1;

  IF v_target = auth.uid() OR v_email = public.invitation_my_email() THEN
    RAISE EXCEPTION 'No podés invitarte a vos mismo' USING ERRCODE = 'IV008';
  END IF;

  SELECT i.* INTO v_inv
    FROM public.booking_invitations i
   WHERE i.booking_id = p_booking
     AND (i.invitee_email = v_email
          OR (v_target IS NOT NULL AND i.invitee_user_id = v_target))
   ORDER BY (i.invitee_user_id = v_target) DESC NULLS LAST
   LIMIT 1;

  IF FOUND THEN
    IF v_inv.status IN ('PENDING', 'ACCEPTED') THEN
      RAISE EXCEPTION 'Esa persona ya está invitada' USING ERRCODE = 'IV006';
    END IF;
    -- REVOKED por cancelación de la reserva: la reserva ya estaría cerrada.
    IF v_inv.status = 'REVOKED' AND v_inv.revoked_reason IS DISTINCT FROM 'OWNER' THEN
      RAISE EXCEPTION 'Ya no se puede invitar a esta reserva' USING ERRCODE = 'IV002';
    END IF;

    -- Una REVOKED vuelve a contar para el límite de 50.
    IF v_inv.status = 'REVOKED'
       AND (SELECT count(*) FROM public.booking_invitations
             WHERE booking_id = p_booking AND status <> 'REVOKED') >= 50 THEN
      RAISE EXCEPTION 'Llegaste al máximo de 50 invitaciones por reserva' USING ERRCODE = 'IV005';
    END IF;

    UPDATE public.booking_invitations
       SET status         = 'PENDING',
           responded_at   = NULL,
           revoked_reason = NULL,
           notified_at    = clock_timestamp(),
           updated_at     = now()
     WHERE id = v_inv.id
    RETURNING id INTO v_id;

    RETURN json_build_object('id', v_id);
  END IF;

  IF (SELECT count(*) FROM public.booking_invitations
       WHERE booking_id = p_booking AND status <> 'REVOKED') >= 50 THEN
    RAISE EXCEPTION 'Llegaste al máximo de 50 invitaciones por reserva' USING ERRCODE = 'IV005';
  END IF;

  INSERT INTO public.booking_invitations (booking_id, invitee_email, source, status)
  VALUES (p_booking, v_email, 'EMAIL', 'PENDING')
  RETURNING id INTO v_id;

  RETURN json_build_object('id', v_id);
END;
$$;

REVOKE ALL ON FUNCTION public.invite_booking_by_email(uuid, text) FROM PUBLIC, anon;


-- 4.3 Obtener el link (lo crea si falta). Devuelve el token.
CREATE OR REPLACE FUNCTION public.get_booking_invite_link(p_booking uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  b       public.bookings;
  v_token text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'No autorizado' USING ERRCODE = '42501';
  END IF;

  b := public.invitation_lock_booking(p_booking);
  PERFORM public.invitation_owner_check(b);

  INSERT INTO public.booking_invite_links (booking_id, token)
  VALUES (p_booking, replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''))
  ON CONFLICT (booking_id) DO NOTHING;

  SELECT l.token INTO v_token FROM public.booking_invite_links l WHERE l.booking_id = p_booking;
  RETURN v_token;
END;
$$;

REVOKE ALL ON FUNCTION public.get_booking_invite_link(uuid) FROM PUBLIC, anon;


-- 4.4 Regenerar el link: el token anterior deja de funcionar.
CREATE OR REPLACE FUNCTION public.regenerate_booking_invite_link(p_booking uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  b       public.bookings;
  v_token text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'No autorizado' USING ERRCODE = '42501';
  END IF;

  b := public.invitation_lock_booking(p_booking);
  PERFORM public.invitation_owner_check(b);

  INSERT INTO public.booking_invite_links (booking_id, token)
  VALUES (p_booking, replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''))
  ON CONFLICT (booking_id) DO UPDATE
    SET token      = EXCLUDED.token,
        rotated_at = now()
  RETURNING token INTO v_token;

  RETURN v_token;
END;
$$;

REVOKE ALL ON FUNCTION public.regenerate_booking_invite_link(uuid) FROM PUBLIC, anon;


-- 4.5 Revocar una invitación (PENDING o ACCEPTED → REVOKED por el titular).
CREATE OR REPLACE FUNCTION public.revoke_booking_invitation(p_invitation uuid)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  b          public.bookings;
  v_booking  uuid;
  v_inv      public.booking_invitations;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'No autorizado' USING ERRCODE = '42501';
  END IF;

  SELECT i.booking_id INTO v_booking FROM public.booking_invitations i WHERE i.id = p_invitation;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'No encontramos esa invitación' USING ERRCODE = 'IV009';
  END IF;

  b := public.invitation_lock_booking(v_booking);
  PERFORM public.invitation_owner_check(b);

  SELECT i.* INTO v_inv
    FROM public.booking_invitations i
   WHERE i.id = p_invitation AND i.booking_id = v_booking
     FOR UPDATE;
  IF NOT FOUND OR v_inv.status NOT IN ('PENDING', 'ACCEPTED') THEN
    RAISE EXCEPTION 'No encontramos esa invitación' USING ERRCODE = 'IV009';
  END IF;

  UPDATE public.booking_invitations
     SET status         = 'REVOKED',
         revoked_reason = 'OWNER',
         notified_at    = clock_timestamp(),
         updated_at     = now()
   WHERE id = p_invitation;

  RETURN json_build_object('id', p_invitation);
END;
$$;

REVOKE ALL ON FUNCTION public.revoke_booking_invitation(uuid) FROM PUBLIC, anon;

-- ============================================================
-- 5. RPC DEL INVITADO Y DEL LINK  (tarea 1.4)
--    Sin GRANT todavía: la tarea 1.5 cierra los permisos. Mientras tanto
--    cada función queda sin EXECUTE para PUBLIC y anon.
--    Ninguna respuesta incluye precio, estado de pago, ids de usuarios
--    ni emails.
-- ============================================================

-- Mi invitación por id: por mi usuario o, si todavía no está reclamada, por
-- mi email. Si no es mía devuelve una fila con id nulo. Función interna.
CREATE OR REPLACE FUNCTION public.invitation_resolve_mine(p_invitation uuid)
RETURNS public.booking_invitations
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT i.*
    FROM public.booking_invitations i
   WHERE i.id = p_invitation
     AND (i.invitee_user_id = auth.uid()
          OR (i.invitee_user_id IS NULL
              AND i.invitee_email IS NOT NULL
              AND i.invitee_email = public.invitation_my_email()))
$$;

-- Datos mínimos de una reserva para quien consulta (11.6). `inv` es su fila
-- propia o una fila con id nulo si no tiene. Banderas con la hora del servidor.
--   freeSpots: null si la cancha no tiene límite; si no, capacity - (1 + aceptados), mínimo 0.
--   overlap: solo para una invitación pendiente (o sin fila, desde el link) de un turno abierto.
--   Titular: sin acciones. REVOKED y LEFT: sin acciones.
CREATE OR REPLACE FUNCTION public.invitation_payload(b public.bookings, inv public.booking_invitations)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_state  text;
  v_open   boolean;
  v_owner  boolean;
  v_eff    text;
  v_cap    int;
  v_fac    text;
  v_ven    text;
  v_taken  int;
  v_free   int;
  v_accept boolean;
  v_decl   boolean;
  v_leave  boolean;
  v_over   boolean;
BEGIN
  v_state := public.invitation_booking_state(b);
  v_open  := v_state = 'OPEN';
  v_owner := b.user_id IS NOT DISTINCT FROM auth.uid();

  SELECT f.name, f.capacity, v.name
    INTO v_fac, v_cap, v_ven
    FROM public.facilities f
    JOIN public.venues v ON v.id = f.venue_id
   WHERE f.id = b.facility_id;

  SELECT count(*) INTO v_taken
    FROM public.booking_invitations i
   WHERE i.booking_id = b.id AND i.status = 'ACCEPTED';

  v_free := CASE WHEN v_cap IS NULL THEN NULL ELSE greatest(0, v_cap - (1 + v_taken)) END;
  v_eff  := CASE WHEN inv.id IS NULL THEN NULL
                 ELSE public.invitation_effective_status(inv.status, b.start_datetime) END;

  IF v_owner THEN
    v_accept := false; v_decl := false; v_leave := false;
  ELSIF inv.id IS NULL THEN                       -- llega por el link y todavía no tiene fila
    v_accept := v_open; v_decl := v_open; v_leave := false;
  ELSE
    v_accept := v_open AND inv.status IN ('PENDING', 'DECLINED');
    v_decl   := v_open AND inv.status = 'PENDING';
    v_leave  := v_open AND inv.status = 'ACCEPTED';
  END IF;

  v_over := NOT v_owner
            AND v_open
            AND (inv.id IS NULL OR v_eff = 'PENDING')
            AND public.invitation_overlap(auth.uid(), b.id);

  RETURN jsonb_build_object(
    'facilityName',  v_fac,
    'venueName',     v_ven,
    'startDatetime', b.start_datetime,
    'endDatetime',   b.end_datetime,
    'organizerName', public.person_name(b.user_id),
    'freeSpots',     v_free,
    'myStatus',      v_eff,
    'invitationId',  inv.id,
    'isOwner',       v_owner,
    'canAccept',     v_accept,
    'canDecline',    v_decl,
    'canLeave',      v_leave,
    'overlap',       v_over,
    'readOnly',      v_state = 'CLOSED'
  );
END;
$$;

-- Núcleo compartido de rechazar (por id y por link). Devuelve el id de la
-- invitación. Bloquea la reserva. No toca notified_at (rechazar es una acción
-- propia). Orden de chequeos, igual que invitation_accept_core:
--   reserva no disponible (IV014) → propia reserva (IV011) → turno empezado (IV004)
--   → revocada (IV012) → salió (IV015) → ya aceptada → link sin lugar (IV010).
CREATE OR REPLACE FUNCTION public.invitation_decline_core(
  p_booking uuid,
  p_user    uuid,
  p_source  text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  b       public.bookings;
  v_email text;
  v_inv   public.booking_invitations;
  v_id    uuid;
BEGIN
  IF p_user IS NULL THEN
    RAISE EXCEPTION 'No autorizado' USING ERRCODE = '42501';
  END IF;
  IF p_source IS NULL OR p_source NOT IN ('EMAIL', 'LINK') THEN
    RAISE EXCEPTION 'Origen de invitación inválido' USING ERRCODE = '22023';
  END IF;

  b := public.invitation_lock_booking(p_booking);

  IF b.id IS NULL
     OR b.recurring_booking_id IS NOT NULL
     OR b.status IN ('CANCELLED', 'PENDING')
     OR b.payment_status <> 'PAID' THEN
    RAISE EXCEPTION 'Esta reserva ya no está disponible' USING ERRCODE = 'IV014';
  END IF;

  IF b.user_id = p_user THEN
    RAISE EXCEPTION 'Esta es tu propia reserva' USING ERRCODE = 'IV011';
  END IF;

  IF b.status <> 'CONFIRMED' OR b.start_datetime <= public.server_now() THEN
    RAISE EXCEPTION 'El turno ya empezó' USING ERRCODE = 'IV004';
  END IF;

  SELECT lower(btrim(p.email)) INTO v_email FROM public.profiles p WHERE p.id = p_user;

  SELECT i.* INTO v_inv
    FROM public.booking_invitations i
   WHERE i.booking_id = p_booking
     AND (i.invitee_user_id = p_user
          OR (i.invitee_user_id IS NULL
              AND i.invitee_email IS NOT NULL
              AND i.invitee_email = v_email))
   ORDER BY (i.invitee_user_id = p_user) DESC NULLS LAST
   LIMIT 1;

  IF FOUND THEN
    IF v_inv.status = 'REVOKED' THEN
      RAISE EXCEPTION 'Ya no podés sumarte a esta reserva' USING ERRCODE = 'IV012';
    ELSIF v_inv.status = 'LEFT' THEN
      RAISE EXCEPTION 'Pedile al organizador que te invite de nuevo' USING ERRCODE = 'IV015';
    ELSIF v_inv.status = 'ACCEPTED' THEN
      RAISE EXCEPTION 'Ya aceptaste esta invitación. Si no podés ir, salí del turno';
    ELSIF v_inv.status = 'DECLINED' THEN
      RETURN v_inv.id;                                   -- idempotente
    END IF;

    UPDATE public.booking_invitations
       SET status          = 'DECLINED',
           invitee_user_id = p_user,
           responded_at    = clock_timestamp(),
           updated_at      = now()
     WHERE id = v_inv.id;
    RETURN v_inv.id;
  END IF;

  -- Sin fila previa: solo desde el link. Tope de 50 no revocadas.
  IF (SELECT count(*) FROM public.booking_invitations
       WHERE booking_id = p_booking AND status <> 'REVOKED') >= 50 THEN
    RAISE EXCEPTION 'Este link ya no está disponible' USING ERRCODE = 'IV010';
  END IF;

  INSERT INTO public.booking_invitations
    (booking_id, invitee_user_id, source, status, responded_at)
  VALUES
    (p_booking, p_user, p_source, 'DECLINED', clock_timestamp())
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION public.invitation_resolve_mine(uuid)                                         FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.invitation_payload(public.bookings, public.booking_invitations)       FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.invitation_decline_core(uuid, uuid, text)                             FROM PUBLIC, anon, authenticated;


-- 5.1 Mis invitaciones: las últimas 100 por inicio del turno (más nuevas primero).
--     fetchedAt es la hora del servidor: la pantalla la manda al marcar como visto.
CREATE OR REPLACE FUNCTION public.my_booking_invitations()
RETURNS json
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now   timestamptz := public.server_now();
  v_email text;
  v_items jsonb;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'No autorizado' USING ERRCODE = '42501';
  END IF;

  v_email := public.invitation_my_email();

  SELECT coalesce(jsonb_agg(
           (public.invitation_payload(s.b, s.i) - 'isOwner' - 'invitationId' - 'myStatus')
           || jsonb_build_object(
                'id',            (s.i).id,
                'status',        public.invitation_effective_status((s.i).status, (s.b).start_datetime),
                'revokedReason', (s.i).revoked_reason)
           ORDER BY (s.b).start_datetime DESC, (s.i).id), '[]'::jsonb)
    INTO v_items
    FROM (
      SELECT b, i
        FROM public.booking_invitations i
        JOIN public.bookings b ON b.id = i.booking_id
       WHERE i.invitee_user_id = auth.uid()
          OR (i.invitee_user_id IS NULL
              AND i.invitee_email IS NOT NULL
              AND i.invitee_email = v_email)
       ORDER BY b.start_datetime DESC, i.id
       LIMIT 100
    ) s;

  RETURN json_build_object('fetchedAt', v_now, 'items', v_items);
END;
$$;

REVOKE ALL ON FUNCTION public.my_booking_invitations() FROM PUBLIC, anon;


-- 5.2 Detalle de una invitación propia. Los nombres de los jugadores solo se
--     ven con la invitación aceptada y la reserva sin cancelar: titular +
--     aceptados, solo nombre. En cualquier otro estado guests es null (una
--     REVOKED por cancelación muestra cancha, fecha y hora, sin guests).
CREATE OR REPLACE FUNCTION public.booking_invitation_detail(p_invitation uuid)
RETURNS json
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_inv    public.booking_invitations;
  b        public.bookings;
  v_eff    text;
  v_guests jsonb := NULL;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'No autorizado' USING ERRCODE = '42501';
  END IF;

  v_inv := public.invitation_resolve_mine(p_invitation);
  IF v_inv.id IS NULL THEN
    RAISE EXCEPTION 'No encontramos esa invitación' USING ERRCODE = 'IV009';
  END IF;

  SELECT * INTO b FROM public.bookings WHERE id = v_inv.booking_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'No encontramos esa invitación' USING ERRCODE = 'IV009';
  END IF;

  v_eff := public.invitation_effective_status(v_inv.status, b.start_datetime);

  IF v_eff = 'ACCEPTED' AND b.status <> 'CANCELLED' THEN
    SELECT jsonb_agg(jsonb_build_object('name', g.name, 'isOrganizer', g.is_org)
                     ORDER BY g.is_org DESC, g.name)
      INTO v_guests
      FROM (
        SELECT public.person_name(b.user_id) AS name, true AS is_org
        UNION ALL
        SELECT public.person_name(a.invitee_user_id), false
          FROM public.booking_invitations a
         WHERE a.booking_id = b.id
           AND a.status = 'ACCEPTED'
           AND a.invitee_user_id IS NOT NULL
      ) g;
  END IF;

  RETURN (public.invitation_payload(b, v_inv) - 'isOwner' - 'invitationId' - 'myStatus')
         || jsonb_build_object(
              'id',            v_inv.id,
              'status',        v_eff,
              'revokedReason', v_inv.revoked_reason,
              'guests',        v_guests);
END;
$$;

REVOKE ALL ON FUNCTION public.booking_invitation_detail(uuid) FROM PUBLIC, anon;


-- 5.3 Aceptar por id. El núcleo valida y el trigger decide el cupo (IV003).
CREATE OR REPLACE FUNCTION public.accept_booking_invitation(p_invitation uuid)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_inv public.booking_invitations;
  v_id  uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'No autorizado' USING ERRCODE = '42501';
  END IF;

  v_inv := public.invitation_resolve_mine(p_invitation);
  IF v_inv.id IS NULL THEN
    RAISE EXCEPTION 'No encontramos esa invitación' USING ERRCODE = 'IV009';
  END IF;

  v_id := public.invitation_accept_core(v_inv.booking_id, auth.uid(), v_inv.source);
  RETURN json_build_object('id', v_id);
END;
$$;

REVOKE ALL ON FUNCTION public.accept_booking_invitation(uuid) FROM PUBLIC, anon;


-- 5.4 Rechazar por id. Solo desde PENDING.
CREATE OR REPLACE FUNCTION public.decline_booking_invitation(p_invitation uuid)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_inv public.booking_invitations;
  v_id  uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'No autorizado' USING ERRCODE = '42501';
  END IF;

  v_inv := public.invitation_resolve_mine(p_invitation);
  IF v_inv.id IS NULL THEN
    RAISE EXCEPTION 'No encontramos esa invitación' USING ERRCODE = 'IV009';
  END IF;

  v_id := public.invitation_decline_core(v_inv.booking_id, auth.uid(), v_inv.source);
  RETURN json_build_object('id', v_id);
END;
$$;

REVOKE ALL ON FUNCTION public.decline_booking_invitation(uuid) FROM PUBLIC, anon;


-- 5.5 Salir del turno: solo ACCEPTED y antes del inicio (hora del servidor).
--     No toca notified_at. Quien sale no vuelve a aceptar solo (IV015).
CREATE OR REPLACE FUNCTION public.leave_booking_invitation(p_invitation uuid)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_inv public.booking_invitations;
  b     public.bookings;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'No autorizado' USING ERRCODE = '42501';
  END IF;

  v_inv := public.invitation_resolve_mine(p_invitation);
  IF v_inv.id IS NULL THEN
    RAISE EXCEPTION 'No encontramos esa invitación' USING ERRCODE = 'IV009';
  END IF;

  b := public.invitation_lock_booking(v_inv.booking_id);

  -- Releer con la reserva bloqueada: el estado pudo cambiar mientras esperaba.
  SELECT i.* INTO v_inv
    FROM public.booking_invitations i
   WHERE i.id = p_invitation
     FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'No encontramos esa invitación' USING ERRCODE = 'IV009';
  END IF;

  IF v_inv.status <> 'ACCEPTED' THEN
    RAISE EXCEPTION 'Solo podés salir de un turno que aceptaste';
  END IF;

  IF b.id IS NULL OR b.status <> 'CONFIRMED' OR b.start_datetime <= public.server_now() THEN
    RAISE EXCEPTION 'El turno ya empezó' USING ERRCODE = 'IV004';
  END IF;

  UPDATE public.booking_invitations
     SET status       = 'LEFT',
         responded_at = clock_timestamp(),
         updated_at   = now()
   WHERE id = p_invitation;

  RETURN json_build_object('id', p_invitation);
END;
$$;

REVOKE ALL ON FUNCTION public.leave_booking_invitation(uuid) FROM PUBLIC, anon;


-- 5.6 Consultar un link. Respuesta UNIFORME { available:false } para token con
--     formato inválido, inexistente, regenerado, reserva cancelada, impaga,
--     de turno fijo o ya empezada, y para quien no tiene fila con el tope de
--     50 lleno: no se revela nada de la reserva.
CREATE OR REPLACE FUNCTION public.booking_invitation_by_token(p_token text)
RETURNS json
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_booking uuid;
  b         public.bookings;
  v_inv     public.booking_invitations;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'No autorizado' USING ERRCODE = '42501';
  END IF;

  IF p_token IS NULL OR p_token !~ '^[0-9a-f]{64}$' THEN
    RETURN json_build_object('available', false);
  END IF;

  SELECT l.booking_id INTO v_booking
    FROM public.booking_invite_links l
   WHERE l.token = p_token;
  IF NOT FOUND THEN
    RETURN json_build_object('available', false);
  END IF;

  SELECT * INTO b FROM public.bookings WHERE id = v_booking;
  IF NOT FOUND OR public.invitation_booking_state(b) <> 'OPEN' THEN
    RETURN json_build_object('available', false);
  END IF;

  -- El titular ve su propia reserva, sin acciones.
  IF b.user_id = auth.uid() THEN
    RETURN (jsonb_build_object('available', true) || (public.invitation_payload(b, v_inv) - 'readOnly'))::json;
  END IF;

  v_inv := public.invitation_find_mine(b.id);

  IF v_inv.id IS NULL
     AND (SELECT count(*) FROM public.booking_invitations
           WHERE booking_id = b.id AND status <> 'REVOKED') >= 50 THEN
    RETURN json_build_object('available', false);
  END IF;

  RETURN (jsonb_build_object('available', true) || (public.invitation_payload(b, v_inv) - 'readOnly'))::json;
END;
$$;

REVOKE ALL ON FUNCTION public.booking_invitation_by_token(text) FROM PUBLIC, anon;


-- 5.7 Aceptar por link. Mismo IV010 para cualquier link no disponible.
CREATE OR REPLACE FUNCTION public.accept_invitation_by_token(p_token text)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_booking uuid;
  b         public.bookings;
  v_id      uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'No autorizado' USING ERRCODE = '42501';
  END IF;

  IF p_token IS NULL OR p_token !~ '^[0-9a-f]{64}$' THEN
    RAISE EXCEPTION 'Este link ya no está disponible' USING ERRCODE = 'IV010';
  END IF;

  SELECT l.booking_id INTO v_booking
    FROM public.booking_invite_links l
   WHERE l.token = p_token;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Este link ya no está disponible' USING ERRCODE = 'IV010';
  END IF;

  b := public.invitation_lock_booking(v_booking);
  IF public.invitation_booking_state(b) <> 'OPEN' THEN
    RAISE EXCEPTION 'Este link ya no está disponible' USING ERRCODE = 'IV010';
  END IF;

  v_id := public.invitation_accept_core(v_booking, auth.uid(), 'LINK');
  RETURN json_build_object('id', v_id);
END;
$$;

REVOKE ALL ON FUNCTION public.accept_invitation_by_token(text) FROM PUBLIC, anon;


-- 5.8 Rechazar por link: crea (source LINK) o actualiza a DECLINED. No crea
--     nada si ya está ACCEPTED / LEFT / REVOKED (mensajes claros del núcleo).
CREATE OR REPLACE FUNCTION public.decline_invitation_by_token(p_token text)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_booking uuid;
  b         public.bookings;
  v_id      uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'No autorizado' USING ERRCODE = '42501';
  END IF;

  IF p_token IS NULL OR p_token !~ '^[0-9a-f]{64}$' THEN
    RAISE EXCEPTION 'Este link ya no está disponible' USING ERRCODE = 'IV010';
  END IF;

  SELECT l.booking_id INTO v_booking
    FROM public.booking_invite_links l
   WHERE l.token = p_token;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Este link ya no está disponible' USING ERRCODE = 'IV010';
  END IF;

  b := public.invitation_lock_booking(v_booking);
  IF public.invitation_booking_state(b) <> 'OPEN' THEN
    RAISE EXCEPTION 'Este link ya no está disponible' USING ERRCODE = 'IV010';
  END IF;

  v_id := public.invitation_decline_core(v_booking, auth.uid(), 'LINK');
  RETURN json_build_object('id', v_id);
END;
$$;

REVOKE ALL ON FUNCTION public.decline_invitation_by_token(text) FROM PUBLIC, anon;


-- ============================================================
-- 6. PUNTO AZUL, ADMINISTRACIÓN Y CIERRE DE PERMISOS  (tarea 1.5)
-- ============================================================

-- 6.1 ¿Hay algo nuevo para mí? Filas visibles (por mi usuario o, sin reclamar,
--     por mi email) con notified_at posterior a la última vez que abrí la
--     pestaña, y que sean PENDING con el turno por empezar o REVOKED.
CREATE OR REPLACE FUNCTION public.my_booking_invitations_unseen()
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid   uuid := auth.uid();
  v_now   timestamptz := public.server_now();
  v_email text;
  v_seen  timestamptz;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'No autorizado' USING ERRCODE = '42501';
  END IF;

  v_email := public.invitation_my_email();

  SELECT s.seen_at INTO v_seen
    FROM public.booking_invitations_seen s
   WHERE s.user_id = v_uid;

  RETURN EXISTS (
    SELECT 1
      FROM public.booking_invitations i
      JOIN public.bookings b ON b.id = i.booking_id
     WHERE (i.invitee_user_id = v_uid
            OR (i.invitee_user_id IS NULL
                AND i.invitee_email IS NOT NULL
                AND i.invitee_email = v_email))
       AND i.notified_at > coalesce(v_seen, '-infinity'::timestamptz)
       AND ((i.status = 'PENDING' AND b.start_datetime > v_now)
            OR i.status = 'REVOKED')
  );
END;
$$;


-- 6.2 Marcar como visto hasta p_up_to (la pantalla manda el fetchedAt de la
--     lista). Idempotente y monótona: nunca retrocede y nunca pasa de la hora
--     del servidor. p_up_to nulo = ahora.
CREATE OR REPLACE FUNCTION public.mark_booking_invitations_seen(p_up_to timestamptz DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_now timestamptz := public.server_now();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'No autorizado' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.booking_invitations_seen AS s (user_id, seen_at)
  VALUES (v_uid, least(coalesce(p_up_to, v_now), v_now))
  ON CONFLICT (user_id) DO UPDATE
     SET seen_at = greatest(s.seen_at, EXCLUDED.seen_at);
END;
$$;


-- 6.3 Jugadores confirmados de una reserva para el panel de administración.
--     ADMIN: cualquiera. VENUE_ADMIN con sede asignada: solo las de su sede.
--     Cualquier otro caso (cliente, sede ajena, reserva inexistente) devuelve
--     [] sin error. Solo nombres: nunca ids, emails ni teléfonos.
CREATE OR REPLACE FUNCTION public.admin_booking_guests(p_booking uuid)
RETURNS json
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_allowed boolean := false;
  v_venue   uuid;
  v_guests  jsonb;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'No autorizado' USING ERRCODE = '42501';
  END IF;

  IF p_booking IS NULL THEN
    RETURN '[]'::json;
  END IF;

  IF public.is_admin() THEN
    v_allowed := true;
  ELSIF public.get_my_role() = 'VENUE_ADMIN' AND public.get_my_venue_id() IS NOT NULL THEN
    SELECT f.venue_id INTO v_venue
      FROM public.bookings b
      JOIN public.facilities f ON f.id = b.facility_id
     WHERE b.id = p_booking;
    v_allowed := v_venue IS NOT NULL AND v_venue = public.get_my_venue_id();
  END IF;

  IF NOT v_allowed THEN
    RETURN '[]'::json;
  END IF;

  SELECT coalesce(jsonb_agg(jsonb_build_object('name', g.name) ORDER BY g.name), '[]'::jsonb)
    INTO v_guests
    FROM (
      SELECT public.person_name(a.invitee_user_id) AS name
        FROM public.booking_invitations a
       WHERE a.booking_id = p_booking
         AND a.status = 'ACCEPTED'
         AND a.invitee_user_id IS NOT NULL
    ) g;

  RETURN v_guests::json;
END;
$$;


-- 6.4 CIERRE DE PERMISOS. Las RPC públicas (16) se ejecutan solo con sesión:
--     sin EXECUTE para PUBLIC ni anon, con EXECUTE para authenticated.
--     Las funciones internas (invitation_*, *_core, *_guard, triggers) ya
--     tienen REVOKE a PUBLIC, anon y authenticated y NO reciben GRANT.
--
--     Lista exacta (16):
--       Titular (5):  booking_invitations_owner(uuid), invite_booking_by_email(uuid, text),
--                     get_booking_invite_link(uuid), regenerate_booking_invite_link(uuid),
--                     revoke_booking_invitation(uuid)
--       Invitado (5): my_booking_invitations(), booking_invitation_detail(uuid),
--                     accept_booking_invitation(uuid), decline_booking_invitation(uuid),
--                     leave_booking_invitation(uuid)
--       Link (3):     booking_invitation_by_token(text), accept_invitation_by_token(text),
--                     decline_invitation_by_token(text)
--       Esta sección (3): my_booking_invitations_unseen(), mark_booking_invitations_seen(timestamptz),
--                     admin_booking_guests(uuid)

REVOKE ALL ON FUNCTION public.booking_invitations_owner(uuid)              FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.invite_booking_by_email(uuid, text)          FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_booking_invite_link(uuid)                FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.regenerate_booking_invite_link(uuid)         FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.revoke_booking_invitation(uuid)              FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.my_booking_invitations()                     FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.booking_invitation_detail(uuid)              FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.accept_booking_invitation(uuid)              FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.decline_booking_invitation(uuid)             FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.leave_booking_invitation(uuid)               FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.booking_invitation_by_token(text)            FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.accept_invitation_by_token(text)             FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.decline_invitation_by_token(text)            FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.my_booking_invitations_unseen()              FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.mark_booking_invitations_seen(timestamptz)   FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_booking_guests(uuid)                   FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.booking_invitations_owner(uuid)            TO authenticated;
GRANT EXECUTE ON FUNCTION public.invite_booking_by_email(uuid, text)        TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_booking_invite_link(uuid)              TO authenticated;
GRANT EXECUTE ON FUNCTION public.regenerate_booking_invite_link(uuid)       TO authenticated;
GRANT EXECUTE ON FUNCTION public.revoke_booking_invitation(uuid)            TO authenticated;
GRANT EXECUTE ON FUNCTION public.my_booking_invitations()                   TO authenticated;
GRANT EXECUTE ON FUNCTION public.booking_invitation_detail(uuid)            TO authenticated;
GRANT EXECUTE ON FUNCTION public.accept_booking_invitation(uuid)            TO authenticated;
GRANT EXECUTE ON FUNCTION public.decline_booking_invitation(uuid)           TO authenticated;
GRANT EXECUTE ON FUNCTION public.leave_booking_invitation(uuid)             TO authenticated;
GRANT EXECUTE ON FUNCTION public.booking_invitation_by_token(text)          TO authenticated;
GRANT EXECUTE ON FUNCTION public.accept_invitation_by_token(text)           TO authenticated;
GRANT EXECUTE ON FUNCTION public.decline_invitation_by_token(text)          TO authenticated;
GRANT EXECUTE ON FUNCTION public.my_booking_invitations_unseen()            TO authenticated;
GRANT EXECUTE ON FUNCTION public.mark_booking_invitations_seen(timestamptz) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_booking_guests(uuid)                 TO authenticated;

NOTIFY pgrst, 'reload schema';
