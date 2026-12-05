-- ============================================================
-- 087 · Escuelas de fútbol, Etapa 2: tipos de movimiento de billetera nuevos
-- Va sola: un valor nuevo de un enum no se puede usar en la misma transacción que lo agrega.
--   SCHOOL_HOLD        (−) créditos retenidos al postular a un alumno (F10)
--   SCHOOL_HOLD_REFUND (+) devolución de lo retenido (rechazo, retiro o diferencia al aprobar)
--   SCHOOL_FEE_PAYMENT (−) pago de una cuota (diferencia al aprobar en una división más cara; cuotas mensuales)
-- ============================================================
ALTER TYPE public.wallet_tx_kind ADD VALUE IF NOT EXISTS 'SCHOOL_HOLD';
ALTER TYPE public.wallet_tx_kind ADD VALUE IF NOT EXISTS 'SCHOOL_HOLD_REFUND';
ALTER TYPE public.wallet_tx_kind ADD VALUE IF NOT EXISTS 'SCHOOL_FEE_PAYMENT';
