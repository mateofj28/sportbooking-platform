-- ============================================================
-- 078 · Una sola duración por franja
--
-- Reemplaza lo de la 074 ("varias por franja"). Cada franja ofrece una sola duración de clase.
-- La columna sigue siendo un arreglo (trainer_slots.duration_minutes) para no tocar las funciones
-- que la leen; se exige un solo valor al crear una franja o al cambiar su duración.
-- Las franjas que ya tenían varias se conservan hasta que el entrenador las edite y elija una:
-- así no se cancela ninguna fecha sin pagar sin que él lo decida (E23 la cancela si su duración
-- deja de ofrecerse).
-- ============================================================

CREATE OR REPLACE FUNCTION public.trainer_slot_single_duration()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF (TG_OP = 'INSERT' OR NEW.duration_minutes IS DISTINCT FROM OLD.duration_minutes)
     AND cardinality(NEW.duration_minutes) <> 1 THEN
    RAISE EXCEPTION 'Elegí una sola duración para la clase' USING ERRCODE = 'TR002';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trainer_slot_single_duration ON public.trainer_slots;
CREATE TRIGGER trainer_slot_single_duration BEFORE INSERT OR UPDATE ON public.trainer_slots
  FOR EACH ROW EXECUTE FUNCTION public.trainer_slot_single_duration();

REVOKE ALL ON FUNCTION public.trainer_slot_single_duration() FROM PUBLIC, anon, authenticated;
