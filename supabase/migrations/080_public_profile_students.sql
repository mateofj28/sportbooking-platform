-- ============================================================
-- 080 · Perfil público del entrenador: cantidad de alumnos que tuvo
-- Mismo criterio que la búsqueda (079) y la lista de Alumnos (076): personas distintas con al menos
-- una clase pagada, no cancelada y ya terminada con él. Solo el número.
-- ============================================================

DO $$
DECLARE
  v_def text := pg_get_functiondef('public.trainer_public_profile(uuid)'::regprocedure);
  v_new text;
BEGIN
  v_new := replace(v_def,
    '''isMe'', t.user_id = auth.uid(),',
    '''isMe'', t.user_id = auth.uid(),
      ''students'', (SELECT count(DISTINCT cb.user_id)
                       FROM public.class_bookings cb
                       JOIN public.trainer_classes c ON c.id = cb.class_id
                      WHERE c.trainer_id = t.user_id AND cb.user_id <> t.user_id
                        AND cb.payment_status = ''PAID'' AND cb.status <> ''CANCELLED''
                        AND c.status <> ''CANCELLED'' AND c.end_datetime <= now()),');
  IF v_new = v_def THEN
    RAISE EXCEPTION '080: no se encontró ''isMe'' en trainer_public_profile';
  END IF;
  EXECUTE v_new;
END;
$$;

NOTIFY pgrst, 'reload schema';
