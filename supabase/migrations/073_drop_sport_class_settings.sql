-- ============================================================
-- 073 — Se quita del deporte la duración y el cupo de las clases
-- Desde la 072 los define cada entrenador en sus franjas (trainer_slots.durations / max_students).
-- En Deportes el admin general solo decide si el deporte admite clases (classes_enabled).
-- Ninguna función ni pantalla lee ya estas columnas.
-- ============================================================
ALTER TABLE public.sports DROP COLUMN IF EXISTS class_durations;
ALTER TABLE public.sports DROP COLUMN IF EXISTS class_max_students;

NOTIFY pgrst, 'reload schema';
