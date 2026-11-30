-- ============================================================
-- 075 · Alumnos y mensajes del entrenador
-- Spec: .kiro/specs/alumnos-mensajes
--
-- El entrenador ve a sus alumnos (clase pagada y ya terminada con él) y les deja mensajes.
-- Solo los ven el alumno y el entrenador que los escribió: la tabla no tiene políticas, todo el
-- acceso es por funciones (el admin general y el de sede no leen nada). Enviar pasa por la Edge
-- Function send-trainer-message (service_role) porque además manda el email al alumno.
-- ============================================================

-- ------------------------------------------------------------
-- 1. Tabla
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.trainer_messages (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trainer_id uuid NOT NULL REFERENCES public.trainers(user_id) ON DELETE RESTRICT,
  student_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  body       text NOT NULL CHECK (char_length(btrim(body)) BETWEEN 1 AND 500),
  batch_id   uuid,                    -- el mismo en los mensajes de un "a todos"; NULL = individual
  created_at timestamptz NOT NULL DEFAULT now(),
  edited_at  timestamptz,
  seen_at    timestamptz,
  CONSTRAINT trainer_messages_not_self CHECK (trainer_id <> student_id)
);
CREATE INDEX IF NOT EXISTS idx_trainer_messages_pair    ON public.trainer_messages(trainer_id, student_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_trainer_messages_student ON public.trainer_messages(student_id, created_at DESC);

-- Sin políticas: nadie lee ni escribe la tabla directo (ni siquiera el admin). Solo las funciones.
ALTER TABLE public.trainer_messages ENABLE ROW LEVEL SECURITY;

-- ------------------------------------------------------------
-- 2. ¿Es alumno? = al menos una clase pagada, no cancelada y ya terminada con ese entrenador
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.trainer_is_student(p_trainer uuid, p_student uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1
      FROM public.class_bookings cb
      JOIN public.trainer_classes c ON c.id = cb.class_id
     WHERE c.trainer_id = p_trainer AND cb.user_id = p_student
       AND cb.payment_status = 'PAID' AND cb.status <> 'CANCELLED'
       AND c.status <> 'CANCELLED' AND c.end_datetime <= now()
  );
$$;

-- ------------------------------------------------------------
-- 3. Entrenador: lista de alumnos (sin DNI, teléfono ni email)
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
               d.n AS "completedClasses", d.last_at AS "lastClassAt",
               (SELECT count(*) FROM public.trainer_messages m
                 WHERE m.trainer_id = v_me AND m.student_id = p.id) AS "messagesSent"
          FROM (
            SELECT cb.user_id, count(*)::int AS n, max(c.start_datetime) AS last_at
              FROM public.class_bookings cb
              JOIN public.trainer_classes c ON c.id = cb.class_id
             WHERE c.trainer_id = v_me AND cb.payment_status = 'PAID' AND cb.status <> 'CANCELLED'
               AND c.status <> 'CANCELLED' AND c.end_datetime <= now()
             GROUP BY cb.user_id
          ) d
          JOIN public.profiles p ON p.id = d.user_id
         WHERE v_search = '' OR position(v_search IN lower(p.first_name || ' ' || p.last_name)) > 0
      ) r
  ), '[]'::json);
END;
$$;

-- Historial con un alumno (con "visto")
CREATE OR REPLACE FUNCTION public.trainer_student_messages(p_student uuid)
RETURNS json LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_me uuid := public.require_trainer();
BEGIN
  IF NOT public.trainer_is_student(v_me, p_student) THEN
    RAISE EXCEPTION 'Esa persona no es alumno tuyo' USING ERRCODE = 'TR003';
  END IF;
  RETURN coalesce((
    SELECT json_agg(json_build_object(
             'id', m.id, 'body', m.body, 'createdAt', m.created_at, 'editedAt', m.edited_at,
             'seenAt', m.seen_at, 'isBatch', m.batch_id IS NOT NULL)
           ORDER BY m.created_at DESC)
      FROM public.trainer_messages m
     WHERE m.trainer_id = v_me AND m.student_id = p_student
  ), '[]'::json);
END;
$$;

-- ------------------------------------------------------------
-- 4. Enviar (solo Edge Function / service_role: manda el email después)
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.trainer_message_check(p_trainer uuid, p_body text)
RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_body text := btrim(coalesce(p_body, ''));
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.trainers t JOIN public.profiles pr ON pr.id = t.user_id
                  WHERE t.user_id = p_trainer AND pr.role = 'TRAINER') THEN
    RAISE EXCEPTION 'Solo un entrenador puede hacer esto' USING ERRCODE = 'TR001';
  END IF;
  IF EXISTS (SELECT 1 FROM public.trainers WHERE user_id = p_trainer AND status = 'SUSPENDED') THEN
    RAISE EXCEPTION 'Tu perfil está suspendido: no podés enviar ni editar mensajes' USING ERRCODE = 'TR004';
  END IF;
  IF char_length(v_body) = 0 THEN
    RAISE EXCEPTION 'Escribí el mensaje' USING ERRCODE = 'TR002';
  END IF;
  IF char_length(v_body) > 500 THEN
    RAISE EXCEPTION 'El mensaje puede tener hasta 500 caracteres' USING ERRCODE = 'TR002';
  END IF;
  RETURN v_body;
END;
$$;

CREATE OR REPLACE FUNCTION public.send_trainer_message(p_trainer uuid, p_student uuid, p_body text)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_body text := public.trainer_message_check(p_trainer, p_body);
  v_id   uuid;
BEGIN
  IF NOT public.trainer_is_student(p_trainer, p_student) THEN
    RAISE EXCEPTION 'Esa persona no es alumno tuyo' USING ERRCODE = 'TR003';
  END IF;
  INSERT INTO public.trainer_messages (trainer_id, student_id, body)
  VALUES (p_trainer, p_student, v_body) RETURNING id INTO v_id;
  RETURN json_build_object('recipients', json_build_array(json_build_object('messageId', v_id, 'studentId', p_student)));
END;
$$;

-- A todos los alumnos que lo son en este momento (activos)
CREATE OR REPLACE FUNCTION public.send_trainer_message_all(p_trainer uuid, p_body text)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_body  text := public.trainer_message_check(p_trainer, p_body);
  v_batch uuid := gen_random_uuid();
  v_out   json;
BEGIN
  WITH students AS (
    SELECT DISTINCT cb.user_id
      FROM public.class_bookings cb
      JOIN public.trainer_classes c ON c.id = cb.class_id
      JOIN public.profiles p ON p.id = cb.user_id AND p.is_active
     WHERE c.trainer_id = p_trainer AND cb.user_id <> p_trainer
       AND cb.payment_status = 'PAID' AND cb.status <> 'CANCELLED'
       AND c.status <> 'CANCELLED' AND c.end_datetime <= now()
  ), ins AS (
    INSERT INTO public.trainer_messages (trainer_id, student_id, body, batch_id)
    SELECT p_trainer, s.user_id, v_body, v_batch FROM students s
    RETURNING id, student_id
  )
  SELECT coalesce(json_agg(json_build_object('messageId', id, 'studentId', student_id)), '[]'::json) INTO v_out FROM ins;

  IF json_array_length(v_out) = 0 THEN
    RAISE EXCEPTION 'Todavía no tenés alumnos para escribirles' USING ERRCODE = 'TR003';
  END IF;
  RETURN json_build_object('recipients', v_out);
END;
$$;

-- ------------------------------------------------------------
-- 5. Editar y borrar (solo el autor). Editar lo vuelve a marcar como no visto.
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.trainer_edit_message(p_id uuid, p_body text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_me   uuid := public.require_trainer();
  v_body text := public.trainer_message_check(v_me, p_body);
BEGIN
  UPDATE public.trainer_messages
     SET body = v_body, edited_at = now(), seen_at = NULL
   WHERE id = p_id AND trainer_id = v_me;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Mensaje no encontrado' USING ERRCODE = 'TR003';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.trainer_delete_message(p_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_me uuid := public.require_trainer();
BEGIN
  DELETE FROM public.trainer_messages WHERE id = p_id AND trainer_id = v_me;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Mensaje no encontrado' USING ERRCODE = 'TR003';
  END IF;
END;
$$;

-- ------------------------------------------------------------
-- 6. Alumno: leer sus mensajes y marcarlos como vistos (sigue andando con el entrenador suspendido)
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.my_trainer_messages(p_limit int DEFAULT 50, p_offset int DEFAULT 0)
RETURNS json LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_me uuid := auth.uid();
BEGIN
  IF v_me IS NULL THEN
    RAISE EXCEPTION 'Iniciá sesión' USING ERRCODE = 'TR001';
  END IF;
  RETURN json_build_object(
    'total', (SELECT count(*) FROM public.trainer_messages WHERE student_id = v_me),
    'items', coalesce((
      SELECT json_agg(json_build_object(
               'id', x.id, 'body', x.body, 'createdAt', x.created_at, 'editedAt', x.edited_at, 'seenAt', x.seen_at,
               'trainerId', x.trainer_id, 'trainerName', btrim(p.first_name || ' ' || p.last_name),
               'trainerAvatarUrl', p.avatar_url) ORDER BY x.created_at DESC)
        FROM (
          SELECT * FROM public.trainer_messages
           WHERE student_id = v_me
           ORDER BY created_at DESC
           LIMIT greatest(least(coalesce(p_limit, 50), 100), 1) OFFSET greatest(coalesce(p_offset, 0), 0)
        ) x
        JOIN public.profiles p ON p.id = x.trainer_id
    ), '[]'::json)
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.mark_trainer_messages_seen()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_n integer;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Iniciá sesión' USING ERRCODE = 'TR001';
  END IF;
  UPDATE public.trainer_messages SET seen_at = now() WHERE student_id = auth.uid() AND seen_at IS NULL;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  RETURN v_n;
END;
$$;

-- ------------------------------------------------------------
-- 7. Permisos
-- ------------------------------------------------------------
REVOKE ALL ON FUNCTION public.trainer_is_student(uuid, uuid)            FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.trainer_message_check(uuid, text)         FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.send_trainer_message(uuid, uuid, text)    FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.send_trainer_message_all(uuid, text)      FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.send_trainer_message(uuid, uuid, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.send_trainer_message_all(uuid, text)   TO service_role;

REVOKE ALL ON FUNCTION public.trainer_students(text)                    FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.trainer_student_messages(uuid)            FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.trainer_edit_message(uuid, text)          FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.trainer_delete_message(uuid)              FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.my_trainer_messages(int, int)             FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.mark_trainer_messages_seen()              FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.trainer_students(text)                 TO authenticated;
GRANT EXECUTE ON FUNCTION public.trainer_student_messages(uuid)         TO authenticated;
GRANT EXECUTE ON FUNCTION public.trainer_edit_message(uuid, text)       TO authenticated;
GRANT EXECUTE ON FUNCTION public.trainer_delete_message(uuid)           TO authenticated;
GRANT EXECUTE ON FUNCTION public.my_trainer_messages(int, int)          TO authenticated;
GRANT EXECUTE ON FUNCTION public.mark_trainer_messages_seen()           TO authenticated;

NOTIFY pgrst, 'reload schema';
