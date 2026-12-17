-- ============================================================
-- 104 · Observaciones del entrenador: aviso (punto azul) para el alumno
--
-- student_seen_at = cuándo el alumno vio la observación (NULL = nueva, sin ver). Al editar la observación
-- vuelve a quedar sin ver. Las ya existentes se marcan como vistas para no avisar de lo viejo.
-- ============================================================

ALTER TABLE public.trainer_student_notes ADD COLUMN student_seen_at timestamptz;
UPDATE public.trainer_student_notes SET student_seen_at = now();

CREATE INDEX trainer_student_notes_unseen_idx ON public.trainer_student_notes (student_id) WHERE student_seen_at IS NULL;

-- Editar = nueva para el alumno
DO $$
DECLARE v_def text; v_new text;
BEGIN
  SELECT pg_get_functiondef(p.oid) INTO v_def
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname = 'public' AND p.proname = 'trainer_save_student_note';
  v_new := replace(v_def, 'SET body = v_body, edited_at = now()', 'SET body = v_body, edited_at = now(), student_seen_at = NULL');
  IF v_new = v_def THEN RAISE EXCEPTION 'No se pudo parchear trainer_save_student_note'; END IF;
  EXECUTE v_new;
END $$;

-- Cuántas observaciones sin ver tiene el alumno
CREATE OR REPLACE FUNCTION public.my_trainer_notes_unseen()
RETURNS int LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT count(*)::int FROM public.trainer_student_notes WHERE student_id = auth.uid() AND student_seen_at IS NULL;
$$;

-- Al abrir Mis reservas → Clases las ve
CREATE OR REPLACE FUNCTION public.mark_trainer_notes_seen()
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE public.trainer_student_notes SET student_seen_at = now() WHERE student_id = auth.uid() AND student_seen_at IS NULL;
$$;

REVOKE ALL ON FUNCTION public.my_trainer_notes_unseen(), public.mark_trainer_notes_seen() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_trainer_notes_unseen(), public.mark_trainer_notes_seen() TO authenticated;

NOTIFY pgrst, 'reload schema';
