-- 116: datos de la tarjeta de invitación.
-- Redefine invitation_payload (114, sección 5) igual que antes y agrega solo
-- datos públicos de la cancha: imageUrl, sportName, capacity y occupied.
-- No suma precio, pago, emails ni ids de usuarios.
--   capacity: facilities.capacity (null = sin límite).
--   occupied: lugares ocupados, el titular incluido (1 + aceptados); el mismo
--             cálculo que freeSpots.
-- Las RPC que la usan (my_booking_invitations, booking_invitation_detail,
-- booking_invitation_by_token) solo quitan 'isOwner', 'invitationId',
-- 'myStatus' y 'readOnly', así que las claves nuevas pasan sin cambios.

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
  v_img    text;
  v_sport  text;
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

  -- Datos públicos de la cancha (los mismos que ve cualquiera en el listado).
  SELECT f.name, f.capacity, v.name, f.image_url, s.name
    INTO v_fac, v_cap, v_ven, v_img, v_sport
    FROM public.facilities f
    JOIN public.venues v ON v.id = f.venue_id
    LEFT JOIN public.sports s ON s.id = f.sport_id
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
    'readOnly',      v_state = 'CLOSED',
    'imageUrl',      v_img,
    'sportName',     v_sport,
    'capacity',      v_cap,
    'occupied',      1 + v_taken
  );
END;
$$;

REVOKE ALL ON FUNCTION public.invitation_payload(public.bookings, public.booking_invitations)
  FROM PUBLIC, anon, authenticated;

NOTIFY pgrst, 'reload schema';
