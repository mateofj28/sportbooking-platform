-- 115: invitar por email solo a usuarios registrados (spec invitaciones-reserva, tarea 10.1).
--
-- Cambio respecto de la 114 (sección 4.2): invite_booking_by_email ya no guarda
-- invitaciones para emails sin cuenta. Si no hay un perfil con ese email, rechaza
-- con IV016 antes de buscar filas existentes o escribir. El rechazo va después de
-- validar el formato (IV007) y la autoinvitación (IV008).
--
-- Con cuenta, la fila queda con invitee_user_id = cuenta encontrada (ya reclamada)
-- y invitee_email = email normalizado (source 'EMAIL'); al reactivar también se
-- completa invitee_user_id.
--
-- Las invitaciones PENDING que ya existan de emails sin cuenta (creadas con la 114)
-- se conservan: no se tocan ni se borran. El titular puede revocarlas.
--
-- Códigos nuevos:
--   IV016 Esa persona no está registrada en SportBooking. Compartile el link por WhatsApp para que se registre
--
-- Mismos permisos que la 114 (CREATE OR REPLACE los conserva): sin GRANT nuevo.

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

  -- Solo usuarios registrados: sin cuenta no se guarda nada.
  IF v_target IS NULL THEN
    RAISE EXCEPTION 'Esa persona no está registrada en SportBooking. Compartile el link por WhatsApp para que se registre'
      USING ERRCODE = 'IV016';
  END IF;

  SELECT i.* INTO v_inv
    FROM public.booking_invitations i
   WHERE i.booking_id = p_booking
     AND (i.invitee_email = v_email
          OR i.invitee_user_id = v_target)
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
       SET status          = 'PENDING',
           invitee_user_id = v_target,
           responded_at    = NULL,
           revoked_reason  = NULL,
           notified_at     = clock_timestamp(),
           updated_at      = now()
     WHERE id = v_inv.id
    RETURNING id INTO v_id;

    RETURN json_build_object('id', v_id);
  END IF;

  IF (SELECT count(*) FROM public.booking_invitations
       WHERE booking_id = p_booking AND status <> 'REVOKED') >= 50 THEN
    RAISE EXCEPTION 'Llegaste al máximo de 50 invitaciones por reserva' USING ERRCODE = 'IV005';
  END IF;

  INSERT INTO public.booking_invitations (booking_id, invitee_email, invitee_user_id, source, status)
  VALUES (p_booking, v_email, v_target, 'EMAIL', 'PENDING')
  RETURNING id INTO v_id;

  RETURN json_build_object('id', v_id);
END;
$$;

REVOKE ALL ON FUNCTION public.invite_booking_by_email(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.invite_booking_by_email(uuid, text) TO authenticated;

NOTIFY pgrst, 'reload schema';
