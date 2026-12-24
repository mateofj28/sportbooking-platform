-- ============================================================
-- 113 · Ajustes de textos (spec ajustes-ux-voseo, tarea 6.3)
--   1. Fotos de profesores: se REUTILIZA el bucket público "schools" (migración 086) y la función
--      school_image_ok como Guard_Foto_Profesor (la usa school_save_teacher). No se crea ni se
--      redefine nada de eso aquí.
--   2. Datos: "Septima" -> "Séptima" y "Octaba" -> "Octava" (palabra completa, idempotente) en
--      school_divisions.name, sport_categories.name, schools.name y schools.description.
--   3. Bucket "schools": solo JPG, PNG y WebP (sin GIF), si ningún logo de escuela es GIF.
-- ============================================================

-- 1. Bucket de fotos de profesores: ya existe (086, sección 12): carpeta = id de la escuela,
--    políticas por can_upload_school_folder y validación de URL con school_image_ok.
COMMENT ON FUNCTION public.school_image_ok(uuid, text) IS
  'Guard_Foto_Profesor: acepta NULL, vacío o una URL pública del bucket schools dentro de la carpeta de la escuela (hasta 500 caracteres). La usan school_update_profile y school_save_teacher.';

-- 2. Corrección de datos. Respeta mayúsculas (Septima / septima / SEPTIMA) y salta las filas
--    cuyo nuevo nombre chocaría con el índice único de la tabla.
CREATE OR REPLACE FUNCTION pg_temp.fix_ordinals(p text)
RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(p,
    '\mSeptima\M', 'Séptima', 'g'), '\mseptima\M', 'séptima', 'g'), '\mSEPTIMA\M', 'SÉPTIMA', 'g'),
    '\mOctaba\M',  'Octava',  'g'), '\moctaba\M',  'octava',  'g'), '\mOCTABA\M',  'OCTAVA',  'g');
$$;

DO $$
DECLARE
  n integer;
BEGIN
  -- Divisiones de escuela (único: school_id + nombre sin mayúsculas ni espacios de borde)
  UPDATE public.school_divisions d
     SET name = pg_temp.fix_ordinals(d.name)
   WHERE d.name ~* '\m(Septima|Octaba)\M'
     AND NOT EXISTS (
       SELECT 1 FROM public.school_divisions o
        WHERE o.school_id = d.school_id AND o.id <> d.id
          AND lower(btrim(o.name)) = lower(btrim(pg_temp.fix_ordinals(d.name))));
  GET DIAGNOSTICS n = ROW_COUNT;
  RAISE NOTICE '113: school_divisions.name corregidos: %', n;

  -- Categorías de deporte (único: sport_id + nombre sin mayúsculas ni espacios de borde)
  UPDATE public.sport_categories c
     SET name = pg_temp.fix_ordinals(c.name)
   WHERE c.name ~* '\m(Septima|Octaba)\M'
     AND NOT EXISTS (
       SELECT 1 FROM public.sport_categories o
        WHERE o.sport_id = c.sport_id AND o.id <> c.id
          AND lower(btrim(o.name)) = lower(btrim(pg_temp.fix_ordinals(c.name))));
  GET DIAGNOSTICS n = ROW_COUNT;
  RAISE NOTICE '113: sport_categories.name corregidos: %', n;

  -- Escuelas: nombre y descripción (sin índice único sobre el nombre)
  UPDATE public.schools
     SET name = pg_temp.fix_ordinals(name)
   WHERE name ~* '\m(Septima|Octaba)\M';
  GET DIAGNOSTICS n = ROW_COUNT;
  RAISE NOTICE '113: schools.name corregidos: %', n;

  UPDATE public.schools
     SET description = pg_temp.fix_ordinals(description)
   WHERE description ~* '\m(Septima|Octaba)\M';
  GET DIAGNOSTICS n = ROW_COUNT;
  RAISE NOTICE '113: schools.description corregidos: %', n;
END $$;

-- 3. Bucket "schools" sin GIF. Control: si algún logo de escuela es GIF, se omite.
DO $$
DECLARE
  gifs integer;
BEGIN
  SELECT count(*) INTO gifs
    FROM public.schools
   WHERE logo_url IS NOT NULL AND lower(split_part(logo_url, '?', 1)) LIKE '%.gif';

  IF gifs = 0 THEN
    UPDATE storage.buckets
       SET allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp']
     WHERE id = 'schools';
    RAISE NOTICE '113: bucket schools limitado a JPG, PNG y WebP';
  ELSE
    RAISE NOTICE '113: hay % logo(s) de escuela en GIF; se omite la restricción de tipos del bucket schools (queda la validación del cliente)', gifs;
  END IF;
END $$;

-- 4. Datos de texto (tarea 7.1). Tablas y columnas verificadas en las migraciones 001 y 086:
--    sports.name (text NOT NULL UNIQUE) y school_questions.text (text). Idempotente.
DO $$
DECLARE
  n integer;
BEGIN
  -- 4a. Deporte "Futbol" -> "Fútbol" (requisito 10.4). Coincidencia exacta y con mayúsculas:
  --     no toca "Fútbol 5/7/11". La columna es UNIQUE: si ya existe "Fútbol", se saltea.
  IF EXISTS (SELECT 1 FROM public.sports WHERE name = 'Fútbol') THEN
    RAISE NOTICE '113: sports.name: ya existe "Fútbol"; se omite la corrección de "Futbol"';
  ELSE
    UPDATE public.sports SET name = 'Fútbol' WHERE name = 'Futbol';
    GET DIAGNOSTICS n = ROW_COUNT;
    RAISE NOTICE '113: sports.name corregidos (Futbol -> Fútbol): %', n;
  END IF;

  -- 4b. Pregunta de escuela "Cuántos es 2+2" -> "¿Cuánto es 2+2?"
  UPDATE public.school_questions
     SET text = '¿Cuánto es 2+2?'
   WHERE btrim(text) = 'Cuántos es 2+2';
  GET DIAGNOSTICS n = ROW_COUNT;
  RAISE NOTICE '113: school_questions.text corregidos (Cuántos es 2+2): %', n;
END $$;
