-- ============================================================
-- 093 · Escuelas de fútbol: un alumno (hijo) tiene entre 0 y 18 años
-- Antes se aceptaba hasta 100 años (ej. un "hijo" de 40). Ahora:
--   - guardian_save_student: la fecha de nacimiento tiene que dar 18 años o menos (hoy, hora AR).
--   - school_apply: no se postula a alguien que ya tiene 19 o más (aunque se haya cargado antes).
-- Los alumnos ya cargados con más edad no se tocan: al editarlos hay que corregir la fecha.
-- ============================================================

DO $$
DECLARE
  v_def text := pg_get_functiondef('public.guardian_save_student(uuid, text, text, date, text, text, text)'::regprocedure);
  v_new text;
BEGIN
  v_new := replace(v_def,
    'p_birth_date < public.ar_date(now()) - interval ''100 years'' THEN
    RAISE EXCEPTION ''Revisá la fecha de nacimiento'' USING ERRCODE = ''SC002'';',
    'p_birth_date < public.ar_date(now()) - interval ''100 years'' THEN
    RAISE EXCEPTION ''Revisá la fecha de nacimiento'' USING ERRCODE = ''SC002'';
  END IF;
  IF public.age_years(p_birth_date) > 18 THEN
    RAISE EXCEPTION ''El alumno tiene que tener 18 años o menos: revisá la fecha de nacimiento'' USING ERRCODE = ''SC002'';');
  IF v_new = v_def THEN RAISE EXCEPTION '093: no se encontró la validación de fecha en guardian_save_student'; END IF;
  EXECUTE v_new;
END $$;

DO $$
DECLARE
  v_def text := pg_get_functiondef('public.school_apply(uuid, uuid, jsonb, bigint)'::regprocedure);
  v_new text;
BEGIN
  v_new := replace(v_def,
    'IF NOT EXISTS (SELECT 1 FROM public.students WHERE id = p_student AND guardian_id = v_me) THEN
    RAISE EXCEPTION ''Alumno no encontrado'' USING ERRCODE = ''SC003'';
  END IF;',
    'IF NOT EXISTS (SELECT 1 FROM public.students WHERE id = p_student AND guardian_id = v_me) THEN
    RAISE EXCEPTION ''Alumno no encontrado'' USING ERRCODE = ''SC003'';
  END IF;
  IF (SELECT public.age_years(birth_date) FROM public.students WHERE id = p_student) > 18 THEN
    RAISE EXCEPTION ''Solo se postulan alumnos de 18 años o menos: corregí la fecha de nacimiento en Mis hijos'' USING ERRCODE = ''SC002'';
  END IF;');
  IF v_new = v_def THEN RAISE EXCEPTION '093: no se encontró el chequeo del alumno en school_apply'; END IF;
  EXECUTE v_new;
END $$;

NOTIFY pgrst, 'reload schema';
