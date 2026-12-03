-- ============================================================
-- 082 · Historial global: nombre del entrenador sin espacios dobles
-- Un nombre guardado con un espacio al final ("Matias ") mostraba "Matias  Bassi" (081).
-- ============================================================

DO $$
DECLARE
  v_def text := pg_get_functiondef('public.admin_wallet_history(text, text, text, uuid, uuid, int, int)'::regprocedure);
  v_new text;
BEGIN
  v_new := replace(v_def,
    'btrim(tp.first_name || '' '' || tp.last_name)',
    'concat_ws('' '', nullif(btrim(tp.first_name), ''''), nullif(btrim(tp.last_name), ''''))');
  IF v_new = v_def THEN
    RAISE EXCEPTION '082: no se encontró el nombre del entrenador en admin_wallet_history';
  END IF;
  EXECUTE v_new;
END;
$$;

NOTIFY pgrst, 'reload schema';
