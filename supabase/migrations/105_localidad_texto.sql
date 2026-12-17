-- ============================================================
-- 105 · La interfaz dice "localidad", nunca "municipio"
-- Cambia solo el texto de los mensajes de error de la base. Las columnas y códigos no cambian.
-- ============================================================
DO $$
DECLARE
  r record; v_new text;
  v_changed int := 0;
BEGIN
  FOR r IN
    SELECT p.oid, pg_get_functiondef(p.oid) AS def
      FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public' AND p.prokind = 'f'
       AND pg_get_functiondef(p.oid) ~ '(RAISE EXCEPTION|USING MESSAGE)[^;]*[Mm]unicipio'
  LOOP
    v_new := r.def;
    v_new := replace(v_new, 'El municipio elegido no existe', 'La localidad elegida no existe');
    v_new := replace(v_new, 'Elegí el municipio del complejo', 'Elegí la localidad del complejo');
    v_new := replace(v_new, 'Elegí el municipio donde das la clase', 'Elegí la localidad donde das la clase');
    v_new := replace(v_new, 'Municipio desconocido', 'Localidad desconocida');
    v_new := replace(v_new, 'Municipio inválido', 'Localidad inválida');
    IF v_new <> r.def THEN EXECUTE v_new; v_changed := v_changed + 1; END IF;
  END LOOP;
  RAISE NOTICE 'funciones actualizadas: %', v_changed;
END $$;

NOTIFY pgrst, 'reload schema';
