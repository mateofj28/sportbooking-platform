-- ============================================================
-- 094 · Escuelas: aviso in-app de postulación nueva para los administradores de la escuela
-- Va sola: un valor nuevo de un enum no se puede usar en la misma transacción que lo agrega.
-- ============================================================
ALTER TYPE public.notification_type ADD VALUE IF NOT EXISTS 'SCHOOL_APPLICATION';
