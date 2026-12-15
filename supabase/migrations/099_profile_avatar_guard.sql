-- ============================================================
-- 099 · Foto de perfil: solo fotos subidas a la app
-- Mi Perfil ahora deja subir la foto (bucket avatars, carpeta del usuario). La base acepta como
-- foto nueva solo una URL pública del bucket avatars dentro de la carpeta de ESE usuario
-- (avatars/<id>/...), o vacía para quitarla. Nada de links externos (diseno.md, Imágenes).
-- Las fotos ya guardadas no se tocan: se valida solo cuando cambia.
-- ============================================================

CREATE OR REPLACE FUNCTION public.guard_profile_avatar()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.avatar_url IS NOT NULL AND NEW.avatar_url IS DISTINCT FROM OLD.avatar_url THEN
    IF char_length(NEW.avatar_url) > 500
       OR NEW.avatar_url !~ '^https://[a-z0-9]+\.supabase\.co/storage/v1/object/public/avatars/'
       OR position('/storage/v1/object/public/avatars/' || NEW.id::text || '/' IN NEW.avatar_url) = 0 THEN
      RAISE EXCEPTION 'La foto tiene que subirse desde la app' USING ERRCODE = 'SC002';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS guard_profile_avatar ON public.profiles;
CREATE TRIGGER guard_profile_avatar BEFORE UPDATE OF avatar_url ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.guard_profile_avatar();
REVOKE ALL ON FUNCTION public.guard_profile_avatar() FROM PUBLIC, anon, authenticated;
