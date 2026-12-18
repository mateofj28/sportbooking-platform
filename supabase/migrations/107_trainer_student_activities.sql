-- ============================================================
-- 107 · Actividades que el entrenador deja a un alumno
--
-- Funcionan igual que las observaciones (103/104): las escribe el entrenador sobre un alumno que ya tomó una
-- clase con él, las ven el entrenador y el alumno, y le prenden al alumno el punto azul hasta que las abre.
-- Se guardan en la misma tabla con kind = 'ACTIVITY' (las observaciones son kind = 'NOTE').
-- ============================================================

ALTER TABLE public.trainer_student_notes
  ADD COLUMN kind text NOT NULL DEFAULT 'NOTE' CHECK (kind IN ('NOTE', 'ACTIVITY'));

DROP FUNCTION IF EXISTS public.trainer_list_student_notes(uuid);
DROP FUNCTION IF EXISTS public.trainer_save_student_note(uuid, uuid, text);

CREATE OR REPLACE FUNCTION public.trainer_list_student_notes(p_student uuid, p_kind text DEFAULT 'NOTE')
RETURNS json LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_me uuid := public.require_trainer();
BEGIN
  RETURN coalesce((
    SELECT json_agg(json_build_object('id', n.id, 'body', n.body, 'createdAt', n.created_at, 'editedAt', n.edited_at)
                    ORDER BY n.created_at DESC)
      FROM public.trainer_student_notes n
     WHERE n.trainer_id = v_me AND n.student_id = p_student AND n.kind = p_kind
  ), '[]'::json);
END;
$$;

CREATE OR REPLACE FUNCTION public.trainer_save_student_note(p_student uuid, p_id uuid, p_body text, p_kind text DEFAULT 'NOTE')
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_me    uuid := public.require_trainer();
  v_body  text := btrim(coalesce(p_body, ''));
  v_id    uuid;
  v_label text;
BEGIN
  IF p_kind NOT IN ('NOTE', 'ACTIVITY') THEN
    RAISE EXCEPTION 'Tipo inválido' USING ERRCODE = 'TR002';
  END IF;
  v_label := CASE p_kind WHEN 'ACTIVITY' THEN 'La actividad' ELSE 'La observación' END;
  IF char_length(v_body) < 1 OR char_length(v_body) > 1000 THEN
    RAISE EXCEPTION '% debe tener entre 1 y 1000 caracteres', v_label USING ERRCODE = 'TR002';
  END IF;
  IF NOT public.trainer_has_student(v_me, p_student) THEN
    RAISE EXCEPTION 'Solo podés dejar % a alumnos que ya tomaron una clase con vos',
      CASE p_kind WHEN 'ACTIVITY' THEN 'actividades' ELSE 'observaciones' END USING ERRCODE = 'TR001';
  END IF;
  IF p_id IS NULL THEN
    INSERT INTO public.trainer_student_notes (trainer_id, student_id, body, kind)
    VALUES (v_me, p_student, v_body, p_kind) RETURNING id INTO v_id;
  ELSE
    UPDATE public.trainer_student_notes SET body = v_body, edited_at = now(), student_seen_at = NULL
     WHERE id = p_id AND trainer_id = v_me AND student_id = p_student AND kind = p_kind
    RETURNING id INTO v_id;
    IF v_id IS NULL THEN
      RAISE EXCEPTION 'No se encontró el registro' USING ERRCODE = 'TR003';
    END IF;
  END IF;
  RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION public.trainer_list_student_notes(uuid, text), public.trainer_save_student_note(uuid, uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.trainer_list_student_notes(uuid, text), public.trainer_save_student_note(uuid, uuid, text, text) TO authenticated;

-- Lo que ve el alumno: ahora indica el tipo
CREATE OR REPLACE FUNCTION public.my_trainer_notes()
RETURNS json LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(json_agg(r ORDER BY r."createdAt" DESC), '[]'::json)
    FROM (
      SELECT n.id, n.kind, n.body, n.created_at AS "createdAt", n.edited_at AS "editedAt",
             json_build_object('id', p.id, 'firstName', p.first_name, 'lastName', p.last_name, 'avatarUrl', p.avatar_url) AS trainer
        FROM public.trainer_student_notes n
        JOIN public.profiles p ON p.id = n.trainer_id
       WHERE n.student_id = auth.uid()
       ORDER BY n.created_at DESC
       LIMIT 100
    ) r;
$$;

-- Lista de alumnos: cantidad de observaciones y de actividades por separado
DO $$
DECLARE v_def text; v_new text;
BEGIN
  SELECT pg_get_functiondef(p.oid) INTO v_def
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname = 'public' AND p.proname = 'trainer_students';
  v_new := replace(v_def,
    'WHERE n.trainer_id = v_me AND n.student_id = d.user_id) AS "notes"',
    'WHERE n.trainer_id = v_me AND n.student_id = d.user_id AND n.kind = ''NOTE'') AS "notes",
               (SELECT count(*)::int FROM public.trainer_student_notes n
                 WHERE n.trainer_id = v_me AND n.student_id = d.user_id AND n.kind = ''ACTIVITY'') AS "activities"');
  IF v_new = v_def THEN RAISE EXCEPTION 'No se pudo parchear trainer_students'; END IF;
  EXECUTE v_new;
END $$;

NOTIFY pgrst, 'reload schema';
