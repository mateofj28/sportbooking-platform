-- ============================================================
-- 091 · Escuelas de fútbol, Etapa 5: aviso in-app nuevo para el admin general
-- Va sola: un valor nuevo de un enum no se puede usar en la misma transacción que lo agrega.
--   SCHOOL_PAYOUT_REQUESTED: una escuela pidió que le paguen (Req. 12.2)
-- ============================================================
ALTER TYPE public.notification_type ADD VALUE IF NOT EXISTS 'SCHOOL_PAYOUT_REQUESTED';
