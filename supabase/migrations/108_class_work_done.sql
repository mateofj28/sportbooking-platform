-- ============================================================
-- 108 · Trabajo realizado en la clase
--
-- El entrenador escribe qué se hizo en cada clase (ejercicios, temas, etc.). Lo ven él, el admin general y los
-- alumnos que reservaron esa clase. Solo se puede cargar cuando la clase ya empezó y no está cancelada.
-- Vacío = se borra.
-- ============================================================

ALTER TABLE public.trainer_classes
  ADD COLUMN work_done    text CHECK (work_done IS NULL OR char_length(btrim(work_done)) BETWEEN 1 AND 1000),
  ADD COLUMN work_done_at timestamptz;

CREATE OR REPLACE FUNCTION public.trainer_set_class_work(p_class uuid, p_text text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_me   uuid := public.require_trainer();
  v_text text := nullif(btrim(coalesce(p_text, '')), '');
  c      record;
BEGIN
  SELECT id, status, start_datetime INTO c FROM public.trainer_classes WHERE id = p_class AND trainer_id = v_me;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'No se encontró la clase' USING ERRCODE = 'TR003';
  END IF;
  IF c.status = 'CANCELLED' THEN
    RAISE EXCEPTION 'La clase está cancelada' USING ERRCODE = 'TR002';
  END IF;
  IF c.start_datetime > now() THEN
    RAISE EXCEPTION 'Podés cargar el trabajo realizado cuando la clase ya empezó' USING ERRCODE = 'TR002';
  END IF;
  IF v_text IS NOT NULL AND char_length(v_text) > 1000 THEN
    RAISE EXCEPTION 'El trabajo realizado admite hasta 1000 caracteres' USING ERRCODE = 'TR002';
  END IF;
  UPDATE public.trainer_classes
     SET work_done = v_text, work_done_at = CASE WHEN v_text IS NULL THEN NULL ELSE now() END
   WHERE id = p_class;
END;
$$;
REVOKE ALL ON FUNCTION public.trainer_set_class_work(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.trainer_set_class_work(uuid, text) TO authenticated;

-- class_json (la usan Mis clases, el admin y Mis reservas del alumno): suma el trabajo realizado
DO $$
DECLARE v_def text; v_new text;
BEGIN
  SELECT pg_get_functiondef(p.oid) INTO v_def
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname = 'public' AND p.proname = 'class_json';
  v_new := replace(v_def, '''cancelledAt'', c.cancelled_at,',
    '''workDone'', c.work_done, ''workDoneAt'', c.work_done_at, ''cancelledAt'', c.cancelled_at,');
  IF v_new = v_def THEN RAISE EXCEPTION 'No se pudo parchear class_json'; END IF;
  EXECUTE v_new;
END $$;

NOTIFY pgrst, 'reload schema';
