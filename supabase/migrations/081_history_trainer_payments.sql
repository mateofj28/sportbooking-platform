-- ============================================================
-- 081 · Historial global de créditos: incluye los pagos a entrenadores
--
-- admin_wallet_history (043) juntaba cargas, ajustes y pagos a complejos, pero no los pagos a
-- entrenadores (trainer_settlements, 069): no aparecían en el listado ni en Salidas / Total.
-- Se suman como tipo TRAINER_SETTLEMENT ("Pago a entrenador Nombre"), en negativo como los de
-- complejos. Solo cambia lo que se muestra: no mueve dinero.
-- Se ajusta la función actual sobre su texto (si no se encuentra, la migración falla entera).
-- ============================================================

DO $$
DECLARE
  v_def text := pg_get_functiondef('public.admin_wallet_history(text, text, text, uuid, uuid, int, int)'::regprocedure);
  v_new text;
BEGIN
  v_new := replace(v_def,
    'JOIN public.venues v ON v.id = s.venue_id',
    'JOIN public.venues v ON v.id = s.venue_id
      UNION ALL
      SELECT ts.id, ''TRAINER_SETTLEMENT'', -ts.amount, ts.created_at, NULL,
             ''Pago a entrenador '' || btrim(tp.first_name || '' '' || tp.last_name),
             NULL, NULL, ts.transfer_ref, ts.receipt_path
        FROM public.trainer_settlements ts
        JOIN public.profiles tp ON tp.id = ts.trainer_id');
  IF v_new = v_def THEN
    RAISE EXCEPTION '081: no se encontró el pago a complejos en admin_wallet_history';
  END IF;
  EXECUTE v_new;
END;
$$;

NOTIFY pgrst, 'reload schema';
