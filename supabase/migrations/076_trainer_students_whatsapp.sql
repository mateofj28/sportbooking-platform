-- ============================================================
-- 076 · Alumnos del entrenador: el mensaje va por WhatsApp (sin costo)
-- Spec: .kiro/specs/alumnos-mensajes (cambio)
--
-- Reemplaza el sistema de mensajes de la 075. Ahora el entrenador ve el teléfono de sus alumnos y
-- les escribe desde su propio WhatsApp (link wa.me abierto desde la app). La app no guarda ni envía
-- nada: se quitan la tabla, las funciones, la Edge Function y el email de mensajes.
-- Los 2 mensajes de prueba que había se guardaron aparte antes de borrar la tabla.
-- ============================================================

-- ------------------------------------------------------------
-- 1. Se quita todo lo de mensajes
-- ------------------------------------------------------------
DROP FUNCTION IF EXISTS public.my_trainer_messages(int, int);
DROP FUNCTION IF EXISTS public.mark_trainer_messages_seen();
DROP FUNCTION IF EXISTS public.trainer_student_messages(uuid);
DROP FUNCTION IF EXISTS public.trainer_edit_message(uuid, text);
DROP FUNCTION IF EXISTS public.trainer_delete_message(uuid);
DROP FUNCTION IF EXISTS public.send_trainer_message(uuid, uuid, text);
DROP FUNCTION IF EXISTS public.send_trainer_message_all(uuid, text);
DROP FUNCTION IF EXISTS public.trainer_message_check(uuid, text);
DROP FUNCTION IF EXISTS public.trainer_is_student(uuid, uuid);
DROP TABLE IF EXISTS public.trainer_messages;

-- ------------------------------------------------------------
-- 2. Lista de alumnos del entrenador, ahora con teléfono (sin DNI ni email)
--    Alumno = al menos una clase pagada, no cancelada y ya terminada con ese entrenador.
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.trainer_students(p_search text DEFAULT NULL)
RETURNS json LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_me     uuid := public.require_trainer();
  v_search text := lower(btrim(coalesce(p_search, '')));
BEGIN
  RETURN coalesce((
    SELECT json_agg(r ORDER BY r."lastClassAt" DESC)
      FROM (
        SELECT p.id AS "studentId", p.first_name AS "firstName", p.last_name AS "lastName", p.avatar_url AS "avatarUrl",
               p.phone AS "phone", d.n AS "completedClasses", d.last_at AS "lastClassAt"
          FROM (
            SELECT cb.user_id, count(*)::int AS n, max(c.start_datetime) AS last_at
              FROM public.class_bookings cb
              JOIN public.trainer_classes c ON c.id = cb.class_id
             WHERE c.trainer_id = v_me AND cb.user_id <> v_me
               AND cb.payment_status = 'PAID' AND cb.status <> 'CANCELLED'
               AND c.status <> 'CANCELLED' AND c.end_datetime <= now()
             GROUP BY cb.user_id
          ) d
          JOIN public.profiles p ON p.id = d.user_id
         WHERE v_search = '' OR position(v_search IN lower(p.first_name || ' ' || p.last_name)) > 0
      ) r
  ), '[]'::json);
END;
$$;

REVOKE ALL ON FUNCTION public.trainer_students(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.trainer_students(text) TO authenticated;

NOTIFY pgrst, 'reload schema';
