-- ============================================================
-- 102 · Categorías por deporte y "¿Para quién es la clase?" en las franjas del entrenador
--   - sport_categories: lista propia de cada deporte (Pádel: 8ª a 1ª; los demás, caso por caso).
--     La define el admin general en Deportes (admin_set_sport_categories).
--   - trainer_slots.audience: MALE / FEMALE / MIXED (Masculino / Femenino / Mixto). Informativo:
--     no impide reservar a nadie. Las franjas que ya existían quedan Mixto.
--   - trainer_slot_categories: categorías de la franja (una o varias). Solo en franjas de UN deporte,
--     y tienen que ser de ese deporte.
--   - Se ven en el panel, en el perfil público y se puede filtrar en Entrenadores (search_trainers).
-- ============================================================

-- 1. Categorías de cada deporte
CREATE TABLE IF NOT EXISTS public.sport_categories (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sport_id   uuid NOT NULL REFERENCES public.sports(id) ON DELETE CASCADE,
  name       text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 40),
  position   smallint NOT NULL DEFAULT 0 CHECK (position BETWEEN 0 AND 99),
  is_active  boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_sport_categories_name ON public.sport_categories(sport_id, lower(btrim(name)));
CREATE INDEX IF NOT EXISTS idx_sport_categories_sport ON public.sport_categories(sport_id, position);
ALTER TABLE public.sport_categories ENABLE ROW LEVEL SECURITY;
-- Información pública (como los deportes); se escribe solo con admin_set_sport_categories
DROP POLICY IF EXISTS sport_categories_select ON public.sport_categories;
CREATE POLICY sport_categories_select ON public.sport_categories FOR SELECT USING (true);

-- Pádel arranca con 8ª a 1ª (8ª = principiante, 1ª = el nivel más alto)
INSERT INTO public.sport_categories (sport_id, name, position)
SELECT sp.id, c.name, c.pos
  FROM public.sports sp
 CROSS JOIN (VALUES ('8ª', 0), ('7ª', 1), ('6ª', 2), ('5ª', 3), ('4ª', 4), ('3ª', 5), ('2ª', 6), ('1ª', 7)) AS c(name, pos)
 WHERE lower(sp.name) LIKE 'pad%' OR lower(sp.name) LIKE 'pád%'
ON CONFLICT DO NOTHING;

-- Admin general: lista completa de categorías de un deporte, en orden.
-- Las que se sacan se borran; si alguna franja la usa, se desactiva (la franja la conserva, no se ofrece más).
CREATE OR REPLACE FUNCTION public.admin_set_sport_categories(p_sport uuid, p_names text[])
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_names text[] := ARRAY(SELECT btrim(x) FROM unnest(coalesce(p_names, '{}')) WITH ORDINALITY u(x, i)
                           WHERE btrim(x) <> '' ORDER BY i);
  v_i int;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Solo la administración general define las categorías' USING ERRCODE = 'TR001';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.sports WHERE id = p_sport) THEN
    RAISE EXCEPTION 'Deporte no encontrado' USING ERRCODE = 'TR003';
  END IF;
  IF cardinality(v_names) > 20 THEN
    RAISE EXCEPTION 'Podés cargar hasta 20 categorías por deporte' USING ERRCODE = 'TR002';
  END IF;
  IF EXISTS (SELECT 1 FROM unnest(v_names) x WHERE char_length(x) > 40) THEN
    RAISE EXCEPTION 'Cada categoría puede tener hasta 40 caracteres' USING ERRCODE = 'TR002';
  END IF;
  IF (SELECT count(DISTINCT lower(x)) FROM unnest(v_names) x) <> cardinality(v_names) THEN
    RAISE EXCEPTION 'Hay categorías repetidas' USING ERRCODE = 'TR002';
  END IF;
  -- Las que siguen (por nombre) se reactivan y toman su nuevo orden; las nuevas se crean
  FOR v_i IN 1 .. coalesce(cardinality(v_names), 0) LOOP
    INSERT INTO public.sport_categories (sport_id, name, position, is_active)
    VALUES (p_sport, v_names[v_i], v_i - 1, true)
    ON CONFLICT (sport_id, lower(btrim(name))) DO UPDATE SET position = EXCLUDED.position, is_active = true, name = EXCLUDED.name;
  END LOOP;
  -- Las que se sacaron: se borran si nadie las usa; si no, se desactivan
  DELETE FROM public.sport_categories c
   WHERE c.sport_id = p_sport AND NOT (lower(btrim(c.name)) = ANY (SELECT lower(x) FROM unnest(v_names) x))
     AND NOT EXISTS (SELECT 1 FROM public.trainer_slot_categories sc WHERE sc.category_id = c.id);
  UPDATE public.sport_categories c SET is_active = false
   WHERE c.sport_id = p_sport AND NOT (lower(btrim(c.name)) = ANY (SELECT lower(x) FROM unnest(v_names) x));
  RETURN coalesce((SELECT json_agg(json_build_object('id', id, 'name', name, 'position', position) ORDER BY position)
                     FROM public.sport_categories WHERE sport_id = p_sport AND is_active), '[]'::json);
END;
$$;

-- 2. Franjas: a quién va dirigida y sus categorías
ALTER TABLE public.trainer_slots
  ADD COLUMN IF NOT EXISTS audience text NOT NULL DEFAULT 'MIXED' CHECK (audience IN ('MALE', 'FEMALE', 'MIXED'));

CREATE TABLE IF NOT EXISTS public.trainer_slot_categories (
  slot_id     uuid NOT NULL REFERENCES public.trainer_slots(id) ON DELETE CASCADE,
  category_id uuid NOT NULL REFERENCES public.sport_categories(id) ON DELETE CASCADE,
  PRIMARY KEY (slot_id, category_id)
);
CREATE INDEX IF NOT EXISTS idx_trainer_slot_categories_category ON public.trainer_slot_categories(category_id);
ALTER TABLE public.trainer_slot_categories ENABLE ROW LEVEL SECURITY;   -- sin políticas: se leen con las funciones del panel y del perfil

-- 3. Guardar una franja: + p_audience y p_category_ids (mismo cuerpo de la 101)
DO $$
DECLARE
  v_def text := pg_get_functiondef('public.trainer_save_slot(uuid, smallint, text, text, text, integer, integer, uuid[], integer[], integer, uuid, text)'::regprocedure);
  v_new text := v_def;
  v_before text;
BEGIN
  v_before := v_new;
  v_new := replace(v_new, 'p_locality_code text DEFAULT NULL::text)',
    'p_locality_code text DEFAULT NULL::text, p_audience text DEFAULT ''MIXED''::text, p_category_ids uuid[] DEFAULT ''{}''::uuid[])');
  IF v_new = v_before THEN RAISE EXCEPTION '102: no se encontró la firma de trainer_save_slot'; END IF;

  v_before := v_new;
  v_new := replace(v_new, 'v_loc    text := btrim(coalesce(p_location, ''''));',
    'v_loc    text := btrim(coalesce(p_location, ''''));
  v_cats   uuid[] := coalesce((SELECT array_agg(DISTINCT x) FROM unnest(p_category_ids) x), ''{}'');');
  IF v_new = v_before THEN RAISE EXCEPTION '102: no se encontró la declaración de v_loc'; END IF;

  v_before := v_new;
  v_new := replace(v_new, '  v_len := (public.clock_minutes(p_end)',
    '  -- A quién va dirigida y categorías (migración 102)
  IF coalesce(p_audience, ''MIXED'') NOT IN (''MALE'', ''FEMALE'', ''MIXED'') THEN
    RAISE EXCEPTION ''Elegí para quién es la clase: masculino, femenino o mixto'' USING ERRCODE = ''TR002'';
  END IF;
  IF cardinality(v_cats) > 0 THEN
    IF cardinality(v_sports) <> 1 THEN
      RAISE EXCEPTION ''Las categorías se eligen en franjas de un solo deporte'' USING ERRCODE = ''TR002'';
    END IF;
    -- De ese deporte; activas, o una que la franja ya tenía (se conserva aunque se haya desactivado)
    IF EXISTS (SELECT 1 FROM unnest(v_cats) x
                WHERE NOT EXISTS (SELECT 1 FROM public.sport_categories c
                                   WHERE c.id = x AND c.sport_id = v_sports[1]
                                     AND (c.is_active OR EXISTS (SELECT 1 FROM public.trainer_slot_categories sc
                                                                  WHERE sc.slot_id = p_id AND sc.category_id = x)))) THEN
      RAISE EXCEPTION ''Alguna categoría no es del deporte de la franja'' USING ERRCODE = ''TR002'';
    END IF;
  END IF;
  v_len := (public.clock_minutes(p_end)');
  IF v_new = v_before THEN RAISE EXCEPTION '102: no se encontró el cálculo de la duración'; END IF;

  v_before := v_new;
  v_new := replace(v_new, 'location, venue_id, locality_code,', 'location, venue_id, locality_code, audience,');
  v_new := replace(v_new, 'v_loc, p_venue_id, CASE WHEN p_venue_id IS NULL THEN p_locality_code END,',
    'v_loc, p_venue_id, CASE WHEN p_venue_id IS NULL THEN p_locality_code END, coalesce(p_audience, ''MIXED''),');
  v_new := replace(v_new, 'locality_code = CASE WHEN p_venue_id IS NULL THEN p_locality_code END,',
    'locality_code = CASE WHEN p_venue_id IS NULL THEN p_locality_code END, audience = coalesce(p_audience, ''MIXED''),');
  IF (length(v_new) - length(replace(v_new, 'coalesce(p_audience, ''MIXED'')', ''))) / length('coalesce(p_audience, ''MIXED'')') <> 3 THEN
    RAISE EXCEPTION '102: no se pudo agregar audience al INSERT / UPDATE';
  END IF;

  v_before := v_new;
  v_new := replace(v_new, '  RETURN public.trainer_panel_json(v_me, true);',
    '  -- Categorías: la lista que llega reemplaza a la anterior
  DELETE FROM public.trainer_slot_categories WHERE slot_id = v_id AND NOT (category_id = ANY (v_cats));
  INSERT INTO public.trainer_slot_categories (slot_id, category_id)
  SELECT v_id, x FROM unnest(v_cats) x ON CONFLICT DO NOTHING;
  RETURN public.trainer_panel_json(v_me, true);');
  IF v_new = v_before THEN RAISE EXCEPTION '102: no se encontró el final de trainer_save_slot'; END IF;
  EXECUTE v_new;
END $$;
DROP FUNCTION IF EXISTS public.trainer_save_slot(uuid, smallint, text, text, text, integer, integer, uuid[], integer[], integer, uuid, text);
REVOKE ALL ON FUNCTION public.trainer_save_slot(uuid, smallint, text, text, text, integer, integer, uuid[], integer[], integer, uuid, text, text, uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.trainer_save_slot(uuid, smallint, text, text, text, integer, integer, uuid[], integer[], integer, uuid, text, text, uuid[]) TO authenticated;

-- 4. Panel y perfil público: cada franja con audience y categories
DO $$
DECLARE
  v_fn  text;
  v_def text;
  v_new text;
BEGIN
  FOREACH v_fn IN ARRAY ARRAY['public.trainer_panel_json(uuid, boolean)', 'public.trainer_public_profile(uuid)'] LOOP
    v_def := pg_get_functiondef(v_fn::regprocedure);
    v_new := replace(v_def, '''location'', s.location,',
      '''location'', s.location, ''audience'', s.audience,
                 ''categories'', coalesce((SELECT json_agg(json_build_object(''id'', c.id, ''name'', c.name) ORDER BY c.position)
                                             FROM public.trainer_slot_categories sc JOIN public.sport_categories c ON c.id = sc.category_id
                                            WHERE sc.slot_id = s.id), ''[]''::json),');
    IF (length(v_new) - length(replace(v_new, '''audience'', s.audience', ''))) / length('''audience'', s.audience') <> 1 THEN
      RAISE EXCEPTION '102: no se pudo agregar audience / categories en %', v_fn;
    END IF;
    EXECUTE v_new;
  END LOOP;
END $$;

-- 5. Buscador: filtros "Para" (p_audience) y "Categoría" (p_category)
--    Femenino / Masculino incluyen las franjas mixtas; Mixto, solo las mixtas.
DO $$
DECLARE
  v_def text := pg_get_functiondef('public.search_trainers(uuid, int, text, int, int)'::regprocedure);
  v_new text := v_def;
  v_before text;
BEGIN
  v_before := v_new;
  v_new := replace(v_new, 'p_locality text DEFAULT NULL::text,',
    'p_locality text DEFAULT NULL::text, p_audience text DEFAULT NULL::text, p_category uuid DEFAULT NULL::uuid,');
  IF v_new = v_before THEN RAISE EXCEPTION '102: no se encontró p_locality en search_trainers'; END IF;

  v_before := v_new;
  v_new := replace(v_new,
    '         AND EXISTS (SELECT 1 FROM public.trainer_slot_sports ss JOIN public.sports sp ON sp.id = ss.sport_id',
    '         AND (p_audience IS NULL OR s.audience = p_audience OR (p_audience <> ''MIXED'' AND s.audience = ''MIXED''))
         AND (p_category IS NULL OR EXISTS (SELECT 1 FROM public.trainer_slot_categories sc
                                             WHERE sc.slot_id = s.id AND sc.category_id = p_category))
         AND EXISTS (SELECT 1 FROM public.trainer_slot_sports ss JOIN public.sports sp ON sp.id = ss.sport_id');
  IF (length(v_new) - length(replace(v_new, 'p_category IS NULL OR EXISTS', ''))) / length('p_category IS NULL OR EXISTS') <> 1 THEN
    RAISE EXCEPTION '102: no se pudo agregar los filtros a search_trainers';
  END IF;
  v_before := v_new;
  v_new := replace(v_new, '  IF p_dow IS NOT NULL AND p_dow NOT BETWEEN 0 AND 6 THEN',
    '  IF p_audience IS NOT NULL AND p_audience NOT IN (''MALE'', ''FEMALE'', ''MIXED'') THEN
    RAISE EXCEPTION ''Filtro inválido'' USING ERRCODE = ''TR002'';
  END IF;
  IF p_dow IS NOT NULL AND p_dow NOT BETWEEN 0 AND 6 THEN');
  IF v_new = v_before THEN RAISE EXCEPTION '102: no se encontró la validación del día'; END IF;
  EXECUTE v_new;
END $$;
DROP FUNCTION IF EXISTS public.search_trainers(uuid, int, text, int, int);
REVOKE ALL ON FUNCTION public.search_trainers(uuid, int, text, text, uuid, int, int) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.search_trainers(uuid, int, text, text, uuid, int, int) TO anon, authenticated;

REVOKE ALL ON FUNCTION public.admin_set_sport_categories(uuid, text[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_sport_categories(uuid, text[]) TO authenticated;

NOTIFY pgrst, 'reload schema';
