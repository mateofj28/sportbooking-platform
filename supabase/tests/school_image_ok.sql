-- Verificación de school_image_ok (migración 086) y de las políticas del bucket schools.
-- Spec ajustes-ux-voseo, tarea 6.5. Property 8 y requisito 12.14.
-- Solo lee: BEGIN ... ROLLBACK, sin modificar datos. Falla con EXCEPTION si algo no se cumple.
-- Uso (base local): psql "$DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/school_image_ok.sql

BEGIN;

DO $$
DECLARE
  s1   uuid := '11111111-1111-1111-1111-111111111111';
  s2   uuid := '22222222-2222-2222-2222-222222222222';
  base text := 'https://abc.supabase.co/storage/v1/object/public/schools/';
  pad  text;
  n    int := 0;
  c    record;
BEGIN
  -- Property 8: casos (escuela, url, esperado, descripción)
  FOR c IN
    SELECT * FROM (VALUES
      (s1, NULL::text,                         true,  'nula'),
      (s1, '',                                 true,  'vacía'),
      (s1, base || s1 || '/foto.jpg',          true,  'carpeta de la escuela'),
      (s1, base || s1 || '/a/b.png',           true,  'subcarpeta de la escuela'),
      (s1, base || s2 || '/foto.jpg',          false, 'otra escuela'),
      (s1, 'https://abc.supabase.co/storage/v1/object/public/venues/' || s1 || '/foto.jpg', false, 'otro bucket'),
      (s1, 'https://abc.supabase.co/storage/v1/object/public/avatars/' || s1 || '/foto.jpg', false, 'otro bucket (avatars)'),
      (s1, 'http://abc.supabase.co/storage/v1/object/public/schools/' || s1 || '/foto.jpg', false, 'sin https'),
      (s1, 'https://example.com/foto.jpg',     false, 'URL externa'),
      (s1, base || s1,                         false, 'sin barra ni archivo'),
      (s1, ' ',                                false, 'solo espacio (el llamador hace btrim)')
    ) AS t(school, url, expected, label)
  LOOP
    IF public.school_image_ok(c.school, c.url) IS DISTINCT FROM c.expected THEN
      RAISE EXCEPTION 'school_image_ok falló en el caso "%": esperado %, obtuvo %',
        c.label, c.expected, public.school_image_ok(c.school, c.url);
    END IF;
    n := n + 1;
  END LOOP;

  -- Límite de 500 caracteres: exactamente 500 sí, 501 no
  pad := repeat('a', 500 - length(base || s1 || '/') - 4) || '.jpg';
  IF length(base || s1 || '/' || pad) <> 500 THEN
    RAISE EXCEPTION 'Armado del caso de 500 caracteres incorrecto (%)', length(base || s1 || '/' || pad);
  END IF;
  IF NOT public.school_image_ok(s1, base || s1 || '/' || pad) THEN
    RAISE EXCEPTION 'school_image_ok debería aceptar 500 caracteres';
  END IF;
  IF public.school_image_ok(s1, base || s1 || '/' || pad || 'a') THEN
    RAISE EXCEPTION 'school_image_ok debería rechazar 501 caracteres';
  END IF;

  RAISE NOTICE 'OK school_image_ok: % casos + límite 500/501', n;
END $$;

-- Requisito 12.14: el bucket schools solo admite escrituras de quien administra la carpeta
DO $$
DECLARE
  v_cmd text;
  cnt  int;
BEGIN
  FOR v_cmd IN SELECT unnest(ARRAY['INSERT', 'UPDATE', 'DELETE']) LOOP
    SELECT count(*) INTO cnt
      FROM pg_policies p
     WHERE p.schemaname = 'storage' AND p.tablename = 'objects' AND p.cmd = v_cmd
       AND (coalesce(p.qual, '') || ' ' || coalesce(p.with_check, '')) LIKE '%''schools''%'
       AND (coalesce(p.qual, '') || ' ' || coalesce(p.with_check, '')) LIKE '%can_upload_school_folder%';
    IF cnt < 1 THEN
      RAISE EXCEPTION 'Falta una política % en storage.objects para el bucket schools con can_upload_school_folder', v_cmd;
    END IF;
  END LOOP;

  -- Ninguna política de escritura sobre schools puede ser abierta (sin can_upload_school_folder)
  SELECT count(*) INTO cnt
    FROM pg_policies p
   WHERE p.schemaname = 'storage' AND p.tablename = 'objects'
     AND p.cmd IN ('INSERT', 'UPDATE', 'DELETE', 'ALL')
     AND (coalesce(p.qual, '') || ' ' || coalesce(p.with_check, '')) LIKE '%''schools''%'
     AND (coalesce(p.qual, '') || ' ' || coalesce(p.with_check, '')) NOT LIKE '%can_upload_school_folder%';
  IF cnt > 0 THEN
    RAISE EXCEPTION '% política(s) de escritura sobre el bucket schools no usan can_upload_school_folder', cnt;
  END IF;

  RAISE NOTICE 'OK políticas del bucket schools: insert/update/delete con can_upload_school_folder';
END $$;

ROLLBACK;
