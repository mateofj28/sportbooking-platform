-- ============================================================
-- 101 · Franjas en "otro lugar": también llevan el municipio
-- Así entran en el filtro "¿Dónde querés entrenar?" de Entrenadores (100).
--   - trainer_slots.locality_code: municipio del catálogo ar_localities. Solo se guarda en las
--     franjas con lugar escrito a mano; con complejo, el municipio es el del complejo (y se
--     actualiza solo si el complejo cambia).
--   - trainer_save_slot recibe p_locality_code: obligatorio para guardar una franja sin complejo.
--     Las franjas viejas sin municipio siguen igual hasta que el entrenador las edite.
--   - search_trainers usa el municipio del complejo o, si no tiene, el de la franja.
-- ============================================================

ALTER TABLE public.trainer_slots
  ADD COLUMN IF NOT EXISTS locality_code text REFERENCES public.ar_localities(code) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_trainer_slots_locality ON public.trainer_slots(locality_code) WHERE locality_code IS NOT NULL;

-- 1. Guardar una franja: mismo cuerpo + p_locality_code
DO $$
DECLARE
  v_def text := pg_get_functiondef('public.trainer_save_slot(uuid, smallint, text, text, text, integer, integer, uuid[], integer[], integer, uuid)'::regprocedure);
  v_new text := v_def;
  v_before text;
BEGIN
  v_before := v_new;
  v_new := replace(v_new, 'p_venue_id uuid DEFAULT NULL::uuid)', 'p_venue_id uuid DEFAULT NULL::uuid, p_locality_code text DEFAULT NULL::text)');
  IF v_new = v_before THEN RAISE EXCEPTION '101: no se encontró la firma de trainer_save_slot'; END IF;

  v_before := v_new;
  v_new := replace(v_new, '  v_len := (public.clock_minutes(p_end)',
    '  -- Sin complejo, el municipio es obligatorio (filtro "¿Dónde querés entrenar?", migración 101)
  IF p_venue_id IS NULL AND (p_locality_code IS NULL
       OR NOT EXISTS (SELECT 1 FROM public.ar_localities WHERE code = p_locality_code)) THEN
    RAISE EXCEPTION ''Elegí el municipio donde das la clase'' USING ERRCODE = ''TR002'';
  END IF;
  v_len := (public.clock_minutes(p_end)');
  IF v_new = v_before THEN RAISE EXCEPTION '101: no se encontró el cálculo de la duración'; END IF;

  v_before := v_new;
  v_new := replace(v_new, 'location, venue_id,', 'location, venue_id, locality_code,');
  v_new := replace(v_new, 'v_loc, p_venue_id,', 'v_loc, p_venue_id, CASE WHEN p_venue_id IS NULL THEN p_locality_code END,');
  v_new := replace(v_new, 'venue_id = p_venue_id,', 'venue_id = p_venue_id, locality_code = CASE WHEN p_venue_id IS NULL THEN p_locality_code END,');
  IF (length(v_new) - length(replace(v_new, 'p_locality_code END', ''))) / length('p_locality_code END') <> 2
     OR position('location, venue_id, locality_code,' IN v_new) = 0 THEN
    RAISE EXCEPTION '101: no se pudo agregar el municipio al INSERT / UPDATE';
  END IF;
  EXECUTE v_new;
END $$;
DROP FUNCTION IF EXISTS public.trainer_save_slot(uuid, smallint, text, text, text, integer, integer, uuid[], integer[], integer, uuid);
REVOKE ALL ON FUNCTION public.trainer_save_slot(uuid, smallint, text, text, text, integer, integer, uuid[], integer[], integer, uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.trainer_save_slot(uuid, smallint, text, text, text, integer, integer, uuid[], integer[], integer, uuid, text) TO authenticated;

-- 2. Buscador: municipio del complejo o, sin complejo, el de la franja
DO $$
DECLARE
  v_def text := pg_get_functiondef('public.search_trainers(uuid, int, text, int, int)'::regprocedure);
  v_new text;
BEGIN
  v_new := replace(v_def,
    'EXISTS (SELECT 1 FROM public.venues v WHERE v.id = s.venue_id AND v.locality_code = v_loc)',
    'coalesce((SELECT v.locality_code FROM public.venues v WHERE v.id = s.venue_id), s.locality_code) = v_loc');
  v_new := regexp_replace(v_new,
    'EXISTS \(SELECT 1 FROM public\.venues v\s+WHERE v\.id = s\.venue_id AND v\.locality_code = v_loc\)',
    'coalesce((SELECT v.locality_code FROM public.venues v WHERE v.id = s.venue_id), s.locality_code) = v_loc');
  IF (length(v_new) - length(replace(v_new, 's.locality_code) = v_loc', ''))) / length('s.locality_code) = v_loc') <> 2 THEN
    RAISE EXCEPTION '101: no se pudo actualizar search_trainers';
  END IF;
  EXECUTE v_new;
END $$;

-- 3. El panel del entrenador devuelve el municipio de cada franja (para editarla)
DO $$
DECLARE
  v_def text := pg_get_functiondef('public.trainer_panel_json(uuid, boolean)'::regprocedure);
  v_new text;
BEGIN
  v_new := replace(v_def, '''venueId'', s.venue_id,', '''venueId'', s.venue_id, ''localityCode'', s.locality_code,');
  IF v_new = v_def THEN RAISE EXCEPTION '101: no se encontró venueId en trainer_panel_json'; END IF;
  EXECUTE v_new;
END $$;

NOTIFY pgrst, 'reload schema';
