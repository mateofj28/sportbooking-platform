-- ============================================================
-- 071 — El admin general también puede editar lo del entrenador
--   - foto, nombre, apellido y teléfono
--   - descripción corta y experiencia
--   - publicar u ocultar su perfil
-- (el entrenador sigue pudiendo hacerlo él mismo)
-- ============================================================

-- 1. Fotos: el admin general puede subir, cambiar y borrar la foto de cualquier usuario
DROP POLICY IF EXISTS "avatars_admin_insert" ON storage.objects;
CREATE POLICY "avatars_admin_insert" ON storage.objects
  FOR INSERT WITH CHECK (bucket_id = 'avatars' AND public.is_admin());
DROP POLICY IF EXISTS "avatars_admin_update" ON storage.objects;
CREATE POLICY "avatars_admin_update" ON storage.objects
  FOR UPDATE USING (bucket_id = 'avatars' AND public.is_admin());
DROP POLICY IF EXISTS "avatars_admin_delete" ON storage.objects;
CREATE POLICY "avatars_admin_delete" ON storage.objects
  FOR DELETE USING (bucket_id = 'avatars' AND public.is_admin());

-- 2. Datos personales y perfil del entrenador
--    p_avatar_url: '' o NULL = quitar la foto. Si viene, tiene que ser una foto subida a la carpeta
--    de ese entrenador (avatars/<id>/...).
CREATE OR REPLACE FUNCTION public.admin_set_trainer_profile(
  p_trainer uuid, p_first_name text, p_last_name text, p_phone text,
  p_bio text, p_experience text, p_avatar_url text
)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_first  text := regexp_replace(btrim(coalesce(p_first_name, '')), '\s+', ' ', 'g');
  v_last   text := regexp_replace(btrim(coalesce(p_last_name, '')), '\s+', ' ', 'g');
  v_phone  text := NULLIF(btrim(coalesce(p_phone, '')), '');
  v_avatar text := NULLIF(btrim(coalesce(p_avatar_url, '')), '');
  v_local  text;
  v_digits int;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'No autorizado' USING ERRCODE = 'TR001';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.trainers WHERE user_id = p_trainer) THEN
    RAISE EXCEPTION 'Entrenador no encontrado' USING ERRCODE = 'TR003';
  END IF;
  IF char_length(v_first) NOT BETWEEN 1 AND 60 OR char_length(v_last) NOT BETWEEN 1 AND 60 THEN
    RAISE EXCEPTION 'El nombre y el apellido son obligatorios (hasta 60 caracteres)' USING ERRCODE = 'TR002';
  END IF;
  IF char_length(coalesce(p_bio, '')) > 300 THEN
    RAISE EXCEPTION 'La descripción puede tener hasta 300 caracteres' USING ERRCODE = 'TR002';
  END IF;
  IF char_length(coalesce(p_experience, '')) > 1000 THEN
    RAISE EXCEPTION 'La experiencia puede tener hasta 1000 caracteres' USING ERRCODE = 'TR002';
  END IF;
  -- Teléfono: "+<código> <número>" con 8 a 11 dígitos (mismo formato que PhoneInput)
  IF v_phone IS NOT NULL THEN
    IF length(v_phone) > 25 OR v_phone !~ '^\+[0-9]{1,3} [0-9][0-9 -]*$' THEN
      RAISE EXCEPTION 'El teléfono no tiene un formato válido' USING ERRCODE = 'TR002';
    END IF;
    v_local  := substr(v_phone, position(' ' IN v_phone) + 1);
    v_digits := length(regexp_replace(v_local, '[^0-9]', '', 'g'));
    IF v_digits < 8 OR v_digits > 11 THEN
      RAISE EXCEPTION 'El teléfono no tiene un formato válido' USING ERRCODE = 'TR002';
    END IF;
  END IF;
  IF v_avatar IS NOT NULL AND (length(v_avatar) > 500
     OR v_avatar NOT LIKE 'https://%/storage/v1/object/public/avatars/' || p_trainer::text || '/%') THEN
    RAISE EXCEPTION 'La foto no es válida' USING ERRCODE = 'TR002';
  END IF;

  UPDATE public.profiles
     SET first_name = v_first, last_name = v_last, phone = v_phone, avatar_url = v_avatar, updated_at = now()
   WHERE id = p_trainer;
  UPDATE public.trainers
     SET bio = NULLIF(btrim(p_bio), ''), experience = NULLIF(btrim(p_experience), ''), updated_at = now()
   WHERE user_id = p_trainer;
  RETURN public.trainer_panel_json(p_trainer, true);
END;
$$;

-- 3. Publicar u ocultar el perfil de un entrenador. Mismas reglas que cuando lo hace él:
--    suspendido no se publica (primero se reactiva) y hay que cumplir lo que pide el perfil.
CREATE OR REPLACE FUNCTION public.admin_set_trainer_published(p_trainer uuid, p_publish boolean)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_status   public.trainer_status;
  v_problems text[];
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'No autorizado' USING ERRCODE = 'TR001';
  END IF;
  SELECT status INTO v_status FROM public.trainers WHERE user_id = p_trainer FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Entrenador no encontrado' USING ERRCODE = 'TR003';
  END IF;
  IF v_status = 'SUSPENDED' THEN
    RAISE EXCEPTION 'El entrenador está suspendido: primero reactivalo' USING ERRCODE = 'TR004';
  END IF;
  IF p_publish THEN
    v_problems := public.trainer_publish_problems(p_trainer);
    IF cardinality(v_problems) > 0 THEN
      RAISE EXCEPTION 'Para publicar le falta: %', array_to_string(v_problems, '; ')
        USING ERRCODE = 'TR004', DETAIL = to_json(v_problems)::text;
    END IF;
    UPDATE public.trainers SET status = 'PUBLISHED', published_at = coalesce(published_at, now()), updated_at = now()
     WHERE user_id = p_trainer;
  ELSE
    UPDATE public.trainers SET status = 'DRAFT', updated_at = now() WHERE user_id = p_trainer;
  END IF;
  RETURN public.trainer_panel_json(p_trainer, true);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_set_trainer_profile(uuid, text, text, text, text, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_set_trainer_published(uuid, boolean)                          FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_trainer_profile(uuid, text, text, text, text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_trainer_published(uuid, boolean)                          TO authenticated;

NOTIFY pgrst, 'reload schema';
