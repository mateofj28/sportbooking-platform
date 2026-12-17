-- ============================================================
-- 103 · Alumnos del entrenador: categoría automática y observaciones
--
-- Categoría del alumno: sale sola de las clases que tomó. Cada clase guarda una copia de las categorías
-- de su franja al crearse (trainer_class_categories), para que editar o borrar la franja no cambie el historial.
-- Observaciones: las escribe el entrenador sobre un alumno suyo y las ven el entrenador y el alumno.
-- ============================================================

-- ------------------------------------------------------------
-- 1. Categorías por clase (copia al crearse)
-- ------------------------------------------------------------
CREATE TABLE public.trainer_class_categories (
  class_id    uuid NOT NULL REFERENCES public.trainer_classes(id) ON DELETE CASCADE,
  category_id uuid NOT NULL REFERENCES public.sport_categories(id) ON DELETE RESTRICT,
  PRIMARY KEY (class_id, category_id)
);
CREATE INDEX trainer_class_categories_category_idx ON public.trainer_class_categories (category_id);
ALTER TABLE public.trainer_class_categories ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.trg_class_copy_categories()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.slot_id IS NULL THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' THEN
    IF NEW.slot_id IS NOT DISTINCT FROM OLD.slot_id THEN RETURN NEW; END IF;
    DELETE FROM public.trainer_class_categories WHERE class_id = NEW.id;
  END IF;
  INSERT INTO public.trainer_class_categories (class_id, category_id)
  SELECT NEW.id, sc.category_id FROM public.trainer_slot_categories sc WHERE sc.slot_id = NEW.slot_id
  ON CONFLICT DO NOTHING;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.trg_class_copy_categories() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER class_copy_categories_ins AFTER INSERT ON public.trainer_classes
  FOR EACH ROW EXECUTE FUNCTION public.trg_class_copy_categories();
CREATE TRIGGER class_copy_categories_upd AFTER UPDATE OF slot_id ON public.trainer_classes
  FOR EACH ROW EXECUTE FUNCTION public.trg_class_copy_categories();

-- Las clases que ya existen toman las categorías actuales de su franja
INSERT INTO public.trainer_class_categories (class_id, category_id)
SELECT c.id, sc.category_id
  FROM public.trainer_classes c
  JOIN public.trainer_slot_categories sc ON sc.slot_id = c.slot_id
ON CONFLICT DO NOTHING;

-- Una categoría usada por clases no se borra: se desactiva (ver admin_set_sport_categories, 102)
DO $$
DECLARE v_def text; v_new text;
BEGIN
  SELECT pg_get_functiondef(p.oid) INTO v_def
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname = 'public' AND p.proname = 'admin_set_sport_categories';
  v_new := replace(v_def,
    'AND NOT EXISTS (SELECT 1 FROM public.trainer_slot_categories sc WHERE sc.category_id = c.id);',
    'AND NOT EXISTS (SELECT 1 FROM public.trainer_slot_categories sc WHERE sc.category_id = c.id)
     AND NOT EXISTS (SELECT 1 FROM public.trainer_class_categories cc WHERE cc.category_id = c.id);');
  IF v_new = v_def THEN RAISE EXCEPTION 'No se pudo parchear admin_set_sport_categories'; END IF;
  EXECUTE v_new;
END $$;

-- ------------------------------------------------------------
-- 2. Observaciones
-- ------------------------------------------------------------
CREATE TABLE public.trainer_student_notes (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trainer_id uuid NOT NULL REFERENCES public.trainers(user_id) ON DELETE RESTRICT,
  student_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  body       text NOT NULL CHECK (char_length(btrim(body)) BETWEEN 1 AND 1000),
  created_at timestamptz NOT NULL DEFAULT now(),
  edited_at  timestamptz
);
CREATE INDEX trainer_student_notes_pair_idx ON public.trainer_student_notes (trainer_id, student_id, created_at DESC);
CREATE INDEX trainer_student_notes_student_idx ON public.trainer_student_notes (student_id, created_at DESC);
ALTER TABLE public.trainer_student_notes ENABLE ROW LEVEL SECURITY;

-- ¿Tiene el entrenador una clase pagada y terminada con ese alumno?
CREATE OR REPLACE FUNCTION public.trainer_has_student(p_trainer uuid, p_student uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.class_bookings cb
      JOIN public.trainer_classes c ON c.id = cb.class_id
     WHERE c.trainer_id = p_trainer AND cb.user_id = p_student AND cb.user_id <> p_trainer
       AND cb.payment_status = 'PAID' AND cb.status <> 'CANCELLED'
       AND c.status <> 'CANCELLED' AND c.end_datetime <= now());
$$;
REVOKE ALL ON FUNCTION public.trainer_has_student(uuid, uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.trainer_list_student_notes(p_student uuid)
RETURNS json LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_me uuid := public.require_trainer();
BEGIN
  RETURN coalesce((
    SELECT json_agg(json_build_object('id', n.id, 'body', n.body, 'createdAt', n.created_at, 'editedAt', n.edited_at)
                    ORDER BY n.created_at DESC)
      FROM public.trainer_student_notes n
     WHERE n.trainer_id = v_me AND n.student_id = p_student
  ), '[]'::json);
END;
$$;

CREATE OR REPLACE FUNCTION public.trainer_save_student_note(p_student uuid, p_id uuid, p_body text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_me   uuid := public.require_trainer();
  v_body text := btrim(coalesce(p_body, ''));
  v_id   uuid;
BEGIN
  IF char_length(v_body) < 1 OR char_length(v_body) > 1000 THEN
    RAISE EXCEPTION 'La observación debe tener entre 1 y 1000 caracteres' USING ERRCODE = 'TR002';
  END IF;
  IF NOT public.trainer_has_student(v_me, p_student) THEN
    RAISE EXCEPTION 'Solo podés dejar observaciones sobre alumnos que ya tomaron una clase con vos' USING ERRCODE = 'TR001';
  END IF;
  IF p_id IS NULL THEN
    INSERT INTO public.trainer_student_notes (trainer_id, student_id, body)
    VALUES (v_me, p_student, v_body) RETURNING id INTO v_id;
  ELSE
    UPDATE public.trainer_student_notes SET body = v_body, edited_at = now()
     WHERE id = p_id AND trainer_id = v_me AND student_id = p_student
    RETURNING id INTO v_id;
    IF v_id IS NULL THEN
      RAISE EXCEPTION 'No se encontró la observación' USING ERRCODE = 'TR003';
    END IF;
  END IF;
  RETURN v_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.trainer_delete_student_note(p_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_me uuid := public.require_trainer();
BEGIN
  DELETE FROM public.trainer_student_notes WHERE id = p_id AND trainer_id = v_me;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'No se encontró la observación' USING ERRCODE = 'TR003';
  END IF;
END;
$$;

-- Lo que ve el alumno: observaciones que le dejaron sus entrenadores
CREATE OR REPLACE FUNCTION public.my_trainer_notes()
RETURNS json LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(json_agg(r ORDER BY r."createdAt" DESC), '[]'::json)
    FROM (
      SELECT n.id, n.body, n.created_at AS "createdAt", n.edited_at AS "editedAt",
             json_build_object('id', p.id, 'firstName', p.first_name, 'lastName', p.last_name, 'avatarUrl', p.avatar_url) AS trainer
        FROM public.trainer_student_notes n
        JOIN public.profiles p ON p.id = n.trainer_id
       WHERE n.student_id = auth.uid()
       ORDER BY n.created_at DESC
       LIMIT 50
    ) r;
$$;

REVOKE ALL ON FUNCTION public.trainer_list_student_notes(uuid), public.trainer_save_student_note(uuid, uuid, text),
  public.trainer_delete_student_note(uuid), public.my_trainer_notes() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.trainer_list_student_notes(uuid), public.trainer_save_student_note(uuid, uuid, text),
  public.trainer_delete_student_note(uuid), public.my_trainer_notes() TO authenticated;

-- ------------------------------------------------------------
-- 3. Lista de alumnos con categorías y cantidad de observaciones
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
               p.phone AS "phone", d.n AS "completedClasses", d.last_at AS "lastClassAt",
               coalesce((
                 SELECT json_agg(json_build_object('sport', g.sport, 'names', g.names) ORDER BY g.sport)
                   FROM (
                     SELECT s.name AS sport, array_agg(DISTINCT sc.name) AS names
                       FROM public.class_bookings cb2
                       JOIN public.trainer_classes c2 ON c2.id = cb2.class_id
                       JOIN public.trainer_class_categories cc ON cc.class_id = c2.id
                       JOIN public.sport_categories sc ON sc.id = cc.category_id
                       JOIN public.sports s ON s.id = sc.sport_id
                      WHERE c2.trainer_id = v_me AND cb2.user_id = d.user_id
                        AND cb2.payment_status = 'PAID' AND cb2.status <> 'CANCELLED'
                        AND c2.status <> 'CANCELLED' AND c2.end_datetime <= now()
                      GROUP BY s.name
                   ) g
               ), '[]'::json) AS "categories",
               (SELECT count(*)::int FROM public.trainer_student_notes n
                 WHERE n.trainer_id = v_me AND n.student_id = d.user_id) AS "notes"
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

-- ------------------------------------------------------------
-- 4. Mis clases: categorías de cada clase
-- ------------------------------------------------------------
DO $$
DECLARE v_def text; v_new text;
BEGIN
  SELECT pg_get_functiondef(p.oid) INTO v_def
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname = 'public' AND p.proname = 'my_class_bookings';
  v_new := replace(v_def, '''change'', (SELECT json_build_object(',
    '''categories'', coalesce((SELECT json_agg(json_build_object(''id'', sc.id, ''name'', sc.name) ORDER BY sc.position)
        FROM public.trainer_class_categories cc JOIN public.sport_categories sc ON sc.id = cc.category_id
       WHERE cc.class_id = x.class_id), ''[]''::json),
       ''change'', (SELECT json_build_object(');
  IF v_new = v_def THEN RAISE EXCEPTION 'No se pudo parchear my_class_bookings'; END IF;
  EXECUTE v_new;
END $$;

NOTIFY pgrst, 'reload schema';
