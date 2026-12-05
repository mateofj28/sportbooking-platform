-- ============================================================
-- 086 · Escuelas de fútbol — Etapa 1: escuela y estructura (sin dinero)
-- Spec: .kiro/specs/escuela-futbol (F1–F8, F23, F26, F30; Requisitos 1–4, 11, 14.1, 15)
--
-- Sin rol nuevo (F2): ser administrador o profesor de una escuela es una fila en school_members.
-- El admin general crea la escuela (F1). La escuela arma divisiones, horarios, profesores,
-- preguntas y grupos de WhatsApp. Se suman miembros por DNI con invitación que hay que aceptar (F4).
-- Todo se escribe con estas funciones; las tablas no tienen escritura directa (Req. 15).
-- Códigos de error: SC001 permiso, SC002 validación, SC003 no encontrado, SC004 estado.
-- ============================================================

-- 1. Tipos
DO $$ BEGIN CREATE TYPE public.school_status AS ENUM ('DRAFT', 'PUBLISHED', 'SUSPENDED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.school_member_kind AS ENUM ('ADMIN', 'TEACHER');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.school_invitation_status AS ENUM ('PENDING', 'ACCEPTED', 'REJECTED', 'CANCELLED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.school_first_fee_mode AS ENUM ('FULL', 'PRORATED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 2. Tablas
CREATE TABLE IF NOT EXISTS public.schools (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name               text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 2 AND 80),
  description        text CHECK (description IS NULL OR char_length(description) <= 600),
  logo_url           text CHECK (logo_url IS NULL OR char_length(logo_url) <= 500),
  sport_id           uuid NOT NULL REFERENCES public.sports(id) ON DELETE RESTRICT,
  phone              text CHECK (phone IS NULL OR char_length(phone) <= 30),
  whatsapp_group_url text CHECK (whatsapp_group_url IS NULL OR whatsapp_group_url ~ '^https://chat\.whatsapp\.com/[A-Za-z0-9]{10,40}$'),
  status             public.school_status NOT NULL DEFAULT 'DRAFT',
  published_at       timestamptz,
  suspended_at       timestamptz,
  suspended_reason   text CHECK (suspended_reason IS NULL OR char_length(btrim(suspended_reason)) BETWEEN 3 AND 300),
  commission_percent numeric(5,2) NOT NULL DEFAULT 10 CHECK (commission_percent BETWEEN 1 AND 100),
  first_fee_mode     public.school_first_fee_mode NOT NULL DEFAULT 'FULL',
  created_by         uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT schools_suspension_shape CHECK ((status = 'SUSPENDED') = (suspended_at IS NOT NULL AND suspended_reason IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS idx_schools_status ON public.schools(status);

CREATE TABLE IF NOT EXISTS public.school_members (
  school_id  uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  user_id    uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  kind       public.school_member_kind NOT NULL,
  added_by   uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (school_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_school_members_user ON public.school_members(user_id);

CREATE TABLE IF NOT EXISTS public.school_invitations (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id     uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  kind          public.school_member_kind NOT NULL,
  dni           text NOT NULL CHECK (dni ~ '^[0-9]{6,15}$'),
  email         text CHECK (email IS NULL OR (char_length(email) <= 200 AND email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$')),
  user_id       uuid REFERENCES public.profiles(id) ON DELETE CASCADE,
  status        public.school_invitation_status NOT NULL DEFAULT 'PENDING',
  invited_by    uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  answered_at   timestamptz,
  email_sent_at timestamptz,
  CONSTRAINT school_invitations_contact CHECK (user_id IS NOT NULL OR email IS NOT NULL)
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_school_invitations_pending ON public.school_invitations(school_id, dni) WHERE status = 'PENDING';
CREATE INDEX IF NOT EXISTS idx_school_invitations_dni ON public.school_invitations(dni) WHERE status = 'PENDING';

CREATE TABLE IF NOT EXISTS public.school_teachers (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id      uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  first_name     text NOT NULL CHECK (char_length(btrim(first_name)) BETWEEN 1 AND 60),
  last_name      text NOT NULL CHECK (char_length(btrim(last_name)) BETWEEN 1 AND 60),
  photo_url      text CHECK (photo_url IS NULL OR char_length(photo_url) <= 500),
  phone          text CHECK (phone IS NULL OR char_length(phone) <= 30),
  member_user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_school_teachers_school ON public.school_teachers(school_id);

CREATE TABLE IF NOT EXISTS public.school_divisions (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id          uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  name               text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 2 AND 60),
  age_from           smallint CHECK (age_from IS NULL OR age_from BETWEEN 0 AND 99),
  age_to             smallint CHECK (age_to IS NULL OR age_to BETWEEN 0 AND 99),
  venue_id           uuid REFERENCES public.venues(id) ON DELETE SET NULL,
  location           text NOT NULL CHECK (char_length(btrim(location)) BETWEEN 1 AND 200),
  monthly_fee        integer NOT NULL CHECK (monthly_fee BETWEEN 1 AND 10000000),
  capacity           integer NOT NULL CHECK (capacity BETWEEN 1 AND 200),
  whatsapp_group_url text CHECK (whatsapp_group_url IS NULL OR whatsapp_group_url ~ '^https://chat\.whatsapp\.com/[A-Za-z0-9]{10,40}$'),
  is_active          boolean NOT NULL DEFAULT true,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT school_divisions_ages CHECK (age_from IS NULL OR age_to IS NULL OR age_from <= age_to)
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_school_divisions_name ON public.school_divisions(school_id, lower(btrim(name)));
CREATE INDEX IF NOT EXISTS idx_school_divisions_venue ON public.school_divisions(venue_id) WHERE venue_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.school_division_schedules (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  division_id uuid NOT NULL REFERENCES public.school_divisions(id) ON DELETE CASCADE,
  day_of_week smallint NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
  start_time  text NOT NULL CHECK (start_time ~ '^([01][0-9]|2[0-3]):(00|30)$'),
  end_time    text NOT NULL CHECK (end_time   ~ '^([01][0-9]|2[0-3]):(00|30)$'),
  CONSTRAINT school_schedules_order CHECK (end_time > start_time)
);
CREATE INDEX IF NOT EXISTS idx_school_schedules_division ON public.school_division_schedules(division_id, day_of_week);

CREATE TABLE IF NOT EXISTS public.school_division_teachers (
  division_id uuid NOT NULL REFERENCES public.school_divisions(id) ON DELETE CASCADE,
  teacher_id  uuid NOT NULL REFERENCES public.school_teachers(id) ON DELETE CASCADE,
  PRIMARY KEY (division_id, teacher_id)
);

CREATE TABLE IF NOT EXISTS public.school_questions (
  id        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  text      text NOT NULL CHECK (char_length(btrim(text)) BETWEEN 1 AND 200),
  required  boolean NOT NULL DEFAULT false,
  position  smallint NOT NULL CHECK (position BETWEEN 0 AND 9)
);
CREATE INDEX IF NOT EXISTS idx_school_questions_school ON public.school_questions(school_id, position);

-- 3. Ayudas de permisos
CREATE OR REPLACE FUNCTION public.my_school_kind(p_school uuid)
RETURNS public.school_member_kind LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT kind FROM public.school_members WHERE school_id = p_school AND user_id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.school_is_public(p_school uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.schools WHERE id = p_school AND status = 'PUBLISHED');
$$;

-- Ve la escuela por dentro: admin general o cualquier miembro
CREATE OR REPLACE FUNCTION public.can_see_school(p_school uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.is_admin() OR public.my_school_kind(p_school) IS NOT NULL;
$$;

-- Administra la escuela: admin general o miembro ADMIN
CREATE OR REPLACE FUNCTION public.require_school_admin(p_school uuid)
RETURNS uuid LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.schools WHERE id = p_school) THEN
    RAISE EXCEPTION 'Escuela no encontrada' USING ERRCODE = 'SC003';
  END IF;
  IF NOT (public.is_admin() OR public.my_school_kind(p_school) = 'ADMIN') THEN
    RAISE EXCEPTION 'Solo un administrador de la escuela puede hacer esto' USING ERRCODE = 'SC001';
  END IF;
  RETURN auth.uid();
END;
$$;

CREATE OR REPLACE FUNCTION public.require_school_member(p_school uuid)
RETURNS uuid LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.schools WHERE id = p_school) THEN
    RAISE EXCEPTION 'Escuela no encontrada' USING ERRCODE = 'SC003';
  END IF;
  IF NOT public.can_see_school(p_school) THEN
    RAISE EXCEPTION 'No sos miembro de esta escuela' USING ERRCODE = 'SC001';
  END IF;
  RETURN auth.uid();
END;
$$;

-- URL pública del bucket schools dentro de la carpeta de la escuela (o vacía)
CREATE OR REPLACE FUNCTION public.school_image_ok(p_school uuid, p_url text)
RETURNS boolean LANGUAGE sql IMMUTABLE AS $$
  SELECT p_url IS NULL OR p_url = ''
      OR (length(p_url) <= 500 AND p_url LIKE 'https://%/storage/v1/object/public/schools/' || p_school::text || '/%');
$$;

-- Link de grupo de WhatsApp válido (o vacío)
CREATE OR REPLACE FUNCTION public.whatsapp_group_ok(p_url text)
RETURNS boolean LANGUAGE sql IMMUTABLE AS $$
  SELECT p_url IS NULL OR p_url = '' OR p_url ~ '^https://chat\.whatsapp\.com/[A-Za-z0-9]{10,40}$';
$$;

-- 4. RLS: lectura por permisos; nadie escribe directo
ALTER TABLE public.schools                   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.school_members            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.school_invitations        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.school_teachers           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.school_divisions          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.school_division_schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.school_division_teachers  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.school_questions          ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS schools_select ON public.schools;
CREATE POLICY schools_select ON public.schools FOR SELECT USING (status = 'PUBLISHED' OR public.can_see_school(id));
DROP POLICY IF EXISTS school_members_select ON public.school_members;
CREATE POLICY school_members_select ON public.school_members FOR SELECT USING (user_id = auth.uid() OR public.can_see_school(school_id));
DROP POLICY IF EXISTS school_invitations_select ON public.school_invitations;
CREATE POLICY school_invitations_select ON public.school_invitations FOR SELECT USING (user_id = auth.uid() OR public.can_see_school(school_id));
DROP POLICY IF EXISTS school_teachers_select ON public.school_teachers;
CREATE POLICY school_teachers_select ON public.school_teachers FOR SELECT USING (public.school_is_public(school_id) OR public.can_see_school(school_id));
DROP POLICY IF EXISTS school_divisions_select ON public.school_divisions;
CREATE POLICY school_divisions_select ON public.school_divisions FOR SELECT
  USING ((is_active AND public.school_is_public(school_id)) OR public.can_see_school(school_id));
DROP POLICY IF EXISTS school_schedules_select ON public.school_division_schedules;
CREATE POLICY school_schedules_select ON public.school_division_schedules FOR SELECT
  USING (EXISTS (SELECT 1 FROM public.school_divisions d WHERE d.id = division_id
                  AND ((d.is_active AND public.school_is_public(d.school_id)) OR public.can_see_school(d.school_id))));
DROP POLICY IF EXISTS school_division_teachers_select ON public.school_division_teachers;
CREATE POLICY school_division_teachers_select ON public.school_division_teachers FOR SELECT
  USING (EXISTS (SELECT 1 FROM public.school_divisions d WHERE d.id = division_id
                  AND (public.school_is_public(d.school_id) OR public.can_see_school(d.school_id))));
DROP POLICY IF EXISTS school_questions_select ON public.school_questions;
CREATE POLICY school_questions_select ON public.school_questions FOR SELECT USING (public.school_is_public(school_id) OR public.can_see_school(school_id));

-- 5. Lugar de la división vinculado a un complejo (como las franjas de entrenadores, 077)
CREATE OR REPLACE FUNCTION public.school_division_fill_venue()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v record;
BEGIN
  IF NEW.venue_id IS NULL THEN RETURN NEW; END IF;
  SELECT name, address, city, is_active INTO v FROM public.venues WHERE id = NEW.venue_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Ese complejo no existe' USING ERRCODE = 'SC002';
  END IF;
  IF NOT v.is_active AND (TG_OP = 'INSERT' OR NEW.venue_id IS DISTINCT FROM OLD.venue_id) THEN
    RAISE EXCEPTION 'Ese complejo no está disponible' USING ERRCODE = 'SC002';
  END IF;
  NEW.location := public.venue_place_label(v.name, v.address, v.city);
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS school_division_fill_venue ON public.school_divisions;
CREATE TRIGGER school_division_fill_venue BEFORE INSERT OR UPDATE ON public.school_divisions
  FOR EACH ROW EXECUTE FUNCTION public.school_division_fill_venue();

-- Si el complejo cambia de nombre, dirección o municipio: franjas de entrenadores y divisiones
CREATE OR REPLACE FUNCTION public.venue_place_changed()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_label text := public.venue_place_label(NEW.name, NEW.address, NEW.city);
BEGIN
  UPDATE public.trainer_slots SET location = v_label WHERE venue_id = NEW.id AND location IS DISTINCT FROM v_label;
  UPDATE public.school_divisions SET location = v_label WHERE venue_id = NEW.id AND location IS DISTINCT FROM v_label;
  RETURN NULL;
END;
$$;

-- 6. Qué le falta para publicarse (Req. 1.3). Vacío = puede.
CREATE OR REPLACE FUNCTION public.school_publish_problems(p_school uuid)
RETURNS text[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT array_remove(ARRAY[
    CASE WHEN NOT EXISTS (
           SELECT 1 FROM public.school_divisions d
            WHERE d.school_id = p_school AND d.is_active
              AND EXISTS (SELECT 1 FROM public.school_division_schedules s WHERE s.division_id = d.id))
         THEN 'Cargá al menos una división activa con un horario' END,
    CASE WHEN NOT EXISTS (SELECT 1 FROM public.school_members WHERE school_id = p_school AND kind = 'ADMIN')
         THEN 'La escuela necesita al menos un administrador' END
  ], NULL);
$$;

-- Precio final de la cuota (cuota + comisión redondeada al peso, F16)
CREATE OR REPLACE FUNCTION public.school_final_fee(p_fee integer, p_percent numeric)
RETURNS integer LANGUAGE sql IMMUTABLE AS $$
  SELECT p_fee + round(p_fee * p_percent / 100)::int;
$$;

-- 7. Ficha completa de la escuela (panel "Mi escuela" y detalle del admin general)
CREATE OR REPLACE FUNCTION public.school_panel_json(p_school uuid)
RETURNS json LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT json_build_object(
    'schoolId', s.id, 'name', s.name, 'description', s.description, 'logoUrl', s.logo_url,
    'sportId', s.sport_id, 'sportName', sp.name, 'phone', s.phone, 'whatsappGroupUrl', s.whatsapp_group_url,
    'status', s.status, 'publishedAt', s.published_at, 'suspendedAt', s.suspended_at, 'suspendedReason', s.suspended_reason,
    'commissionPercent', s.commission_percent, 'firstFeeMode', s.first_fee_mode, 'createdAt', s.created_at,
    'myKind', public.my_school_kind(s.id), 'isPlatformAdmin', public.is_admin(),
    'publishProblems', to_json(public.school_publish_problems(s.id)),
    'divisions', coalesce((SELECT json_agg(json_build_object(
        'id', d.id, 'name', d.name, 'ageFrom', d.age_from, 'ageTo', d.age_to, 'venueId', d.venue_id, 'location', d.location,
        'monthlyFee', d.monthly_fee, 'finalFee', public.school_final_fee(d.monthly_fee, s.commission_percent),
        'capacity', d.capacity, 'whatsappGroupUrl', d.whatsapp_group_url, 'isActive', d.is_active,
        'schedules', coalesce((SELECT json_agg(json_build_object('id', h.id, 'dayOfWeek', h.day_of_week,
                         'startTime', h.start_time, 'endTime', h.end_time) ORDER BY h.day_of_week, h.start_time)
                         FROM public.school_division_schedules h WHERE h.division_id = d.id), '[]'::json),
        'teacherIds', coalesce((SELECT json_agg(dt.teacher_id) FROM public.school_division_teachers dt WHERE dt.division_id = d.id), '[]'::json))
      ORDER BY d.is_active DESC, d.name) FROM public.school_divisions d WHERE d.school_id = s.id), '[]'::json),
    'teachers', coalesce((SELECT json_agg(json_build_object(
        'id', t.id, 'firstName', t.first_name, 'lastName', t.last_name, 'photoUrl', t.photo_url, 'phone', t.phone,
        'memberUserId', t.member_user_id,
        'divisionIds', coalesce((SELECT json_agg(dt.division_id) FROM public.school_division_teachers dt WHERE dt.teacher_id = t.id), '[]'::json))
      ORDER BY t.last_name, t.first_name) FROM public.school_teachers t WHERE t.school_id = s.id), '[]'::json),
    'members', coalesce((SELECT json_agg(json_build_object(
        'userId', m.user_id, 'firstName', p.first_name, 'lastName', p.last_name, 'email', p.email,
        'kind', m.kind, 'createdAt', m.created_at) ORDER BY m.kind, p.last_name)
      FROM public.school_members m JOIN public.profiles p ON p.id = m.user_id WHERE m.school_id = s.id), '[]'::json),
    'invitations', coalesce((SELECT json_agg(json_build_object(
        'id', i.id, 'kind', i.kind, 'dni', i.dni, 'email', coalesce(i.email, p.email), 'hasAccount', i.user_id IS NOT NULL,
        'name', public.person_name(i.user_id), 'createdAt', i.created_at) ORDER BY i.created_at DESC)
      FROM public.school_invitations i LEFT JOIN public.profiles p ON p.id = i.user_id
      WHERE i.school_id = s.id AND i.status = 'PENDING'), '[]'::json),
    'questions', coalesce((SELECT json_agg(json_build_object('id', q.id, 'text', q.text, 'required', q.required,
        'position', q.position) ORDER BY q.position) FROM public.school_questions q WHERE q.school_id = s.id), '[]'::json)
  )
  FROM public.schools s JOIN public.sports sp ON sp.id = s.sport_id
  WHERE s.id = p_school;
$$;

CREATE OR REPLACE FUNCTION public.school_my_panel(p_school uuid)
RETURNS json LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public.require_school_member(p_school);
  RETURN public.school_panel_json(p_school);
END;
$$;

-- 8. Admin general (F1, Req. 1)
CREATE OR REPLACE FUNCTION public.admin_create_school(
  p_name text, p_description text, p_sport uuid, p_phone text, p_commission numeric, p_first_fee_mode text
)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_id uuid;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Solo la administración general crea escuelas' USING ERRCODE = 'SC001';
  END IF;
  IF char_length(btrim(coalesce(p_name, ''))) NOT BETWEEN 2 AND 80 THEN
    RAISE EXCEPTION 'El nombre tiene que tener entre 2 y 80 caracteres' USING ERRCODE = 'SC002';
  END IF;
  IF char_length(coalesce(p_description, '')) > 600 THEN
    RAISE EXCEPTION 'La descripción puede tener hasta 600 caracteres' USING ERRCODE = 'SC002';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.sports WHERE id = p_sport AND is_active) THEN
    RAISE EXCEPTION 'Elegí un deporte activo' USING ERRCODE = 'SC002';
  END IF;
  IF coalesce(p_commission, 10) NOT BETWEEN 1 AND 100 THEN
    RAISE EXCEPTION 'La comisión tiene que estar entre 1 y 100' USING ERRCODE = 'SC002';
  END IF;
  IF coalesce(p_first_fee_mode, 'FULL') NOT IN ('FULL', 'PRORATED') THEN
    RAISE EXCEPTION 'Modo de primera cuota inválido' USING ERRCODE = 'SC002';
  END IF;
  INSERT INTO public.schools (name, description, sport_id, phone, commission_percent, first_fee_mode, created_by)
  VALUES (btrim(p_name), NULLIF(btrim(coalesce(p_description, '')), ''), p_sport, NULLIF(btrim(coalesce(p_phone, '')), ''),
          round(coalesce(p_commission, 10), 2), coalesce(p_first_fee_mode, 'FULL')::public.school_first_fee_mode, auth.uid())
  RETURNING id INTO v_id;
  RETURN public.school_panel_json(v_id);
END;
$$;

-- Comisión y modo de primera cuota: solo el admin general (F13, F16). Rigen para cuotas nuevas.
CREATE OR REPLACE FUNCTION public.admin_set_school_money(p_school uuid, p_commission numeric, p_first_fee_mode text)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'La comisión la define la administración general' USING ERRCODE = 'SC001';
  END IF;
  IF p_commission IS NULL OR p_commission NOT BETWEEN 1 AND 100 THEN
    RAISE EXCEPTION 'La comisión tiene que estar entre 1 y 100' USING ERRCODE = 'SC002';
  END IF;
  IF p_first_fee_mode NOT IN ('FULL', 'PRORATED') THEN
    RAISE EXCEPTION 'Modo de primera cuota inválido' USING ERRCODE = 'SC002';
  END IF;
  UPDATE public.schools SET commission_percent = round(p_commission, 2), first_fee_mode = p_first_fee_mode::public.school_first_fee_mode,
         updated_at = now() WHERE id = p_school;
  IF NOT FOUND THEN RAISE EXCEPTION 'Escuela no encontrada' USING ERRCODE = 'SC003'; END IF;
  RETURN public.school_panel_json(p_school);
END;
$$;

-- Suspender (con motivo) o reactivar (vuelve a borrador)
CREATE OR REPLACE FUNCTION public.admin_set_school_status(p_school uuid, p_suspend boolean, p_reason text)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'No autorizado' USING ERRCODE = 'SC001';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.schools WHERE id = p_school) THEN
    RAISE EXCEPTION 'Escuela no encontrada' USING ERRCODE = 'SC003';
  END IF;
  IF p_suspend THEN
    IF char_length(btrim(coalesce(p_reason, ''))) NOT BETWEEN 3 AND 300 THEN
      RAISE EXCEPTION 'El motivo de la suspensión es obligatorio (entre 3 y 300 caracteres)' USING ERRCODE = 'SC002';
    END IF;
    UPDATE public.schools SET status = 'SUSPENDED', suspended_at = now(), suspended_reason = btrim(p_reason), updated_at = now()
     WHERE id = p_school;
  ELSE
    UPDATE public.schools SET status = 'DRAFT', suspended_at = NULL, suspended_reason = NULL, updated_at = now()
     WHERE id = p_school AND status = 'SUSPENDED';
  END IF;
  RETURN public.school_panel_json(p_school);
END;
$$;

-- Lista para el admin general, filtrada y paginada
CREATE OR REPLACE FUNCTION public.admin_schools(p_search text DEFAULT NULL, p_status text DEFAULT 'ALL', p_page int DEFAULT 1, p_size int DEFAULT 20)
RETURNS json LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_size int := least(greatest(coalesce(p_size, 20), 1), 100);
  v_page int := greatest(coalesce(p_page, 1), 1);
  v_q    text := lower(btrim(left(coalesce(p_search, ''), 100)));
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'No autorizado' USING ERRCODE = 'SC001';
  END IF;
  IF coalesce(p_status, 'ALL') NOT IN ('ALL', 'DRAFT', 'PUBLISHED', 'SUSPENDED') THEN
    RAISE EXCEPTION 'Estado inválido' USING ERRCODE = 'SC002';
  END IF;
  RETURN (
    WITH f AS (
      SELECT s.* FROM public.schools s
       WHERE (coalesce(p_status, 'ALL') = 'ALL' OR s.status::text = p_status)
         AND (v_q = '' OR position(v_q IN lower(s.name)) > 0)
    )
    SELECT json_build_object(
      'total', (SELECT count(*) FROM f),
      'counts', (SELECT json_build_object('ALL', count(*), 'DRAFT', count(*) FILTER (WHERE status = 'DRAFT'),
                   'PUBLISHED', count(*) FILTER (WHERE status = 'PUBLISHED'), 'SUSPENDED', count(*) FILTER (WHERE status = 'SUSPENDED'))
                   FROM public.schools),
      'items', coalesce((SELECT json_agg(json_build_object(
                 'schoolId', x.id, 'name', x.name, 'logoUrl', x.logo_url, 'status', x.status, 'createdAt', x.created_at,
                 'commissionPercent', x.commission_percent,
                 'divisions', (SELECT count(*) FROM public.school_divisions d WHERE d.school_id = x.id AND d.is_active),
                 'admins', coalesce((SELECT json_agg(public.person_name(m.user_id)) FROM public.school_members m
                                      WHERE m.school_id = x.id AND m.kind = 'ADMIN'), '[]'::json))
               ORDER BY x.created_at DESC)
          FROM (SELECT * FROM f ORDER BY created_at DESC, id LIMIT v_size OFFSET (v_page - 1) * v_size) x), '[]'::json)
    )
  );
END;
$$;

-- 9. Administrador de la escuela (o admin general)
CREATE OR REPLACE FUNCTION public.school_update_profile(
  p_school uuid, p_name text, p_description text, p_logo_url text, p_phone text, p_whatsapp text
)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public.require_school_admin(p_school);
  IF char_length(btrim(coalesce(p_name, ''))) NOT BETWEEN 2 AND 80 THEN
    RAISE EXCEPTION 'El nombre tiene que tener entre 2 y 80 caracteres' USING ERRCODE = 'SC002';
  END IF;
  IF char_length(coalesce(p_description, '')) > 600 THEN
    RAISE EXCEPTION 'La descripción puede tener hasta 600 caracteres' USING ERRCODE = 'SC002';
  END IF;
  IF NOT public.school_image_ok(p_school, btrim(coalesce(p_logo_url, ''))) THEN
    RAISE EXCEPTION 'El logo tiene que subirse desde la app' USING ERRCODE = 'SC002';
  END IF;
  IF char_length(btrim(coalesce(p_phone, ''))) > 30 THEN
    RAISE EXCEPTION 'Revisá el teléfono' USING ERRCODE = 'SC002';
  END IF;
  IF NOT public.whatsapp_group_ok(btrim(coalesce(p_whatsapp, ''))) THEN
    RAISE EXCEPTION 'El grupo de WhatsApp tiene que ser un link de invitación (https://chat.whatsapp.com/...)' USING ERRCODE = 'SC002';
  END IF;
  UPDATE public.schools
     SET name = btrim(p_name), description = NULLIF(btrim(coalesce(p_description, '')), ''),
         logo_url = NULLIF(btrim(coalesce(p_logo_url, '')), ''), phone = NULLIF(btrim(coalesce(p_phone, '')), ''),
         whatsapp_group_url = NULLIF(btrim(coalesce(p_whatsapp, '')), ''), updated_at = now()
   WHERE id = p_school;
  RETURN public.school_panel_json(p_school);
END;
$$;

-- Publicar u ocultar (vuelve a borrador). Exige lo de school_publish_problems; suspendida no.
CREATE OR REPLACE FUNCTION public.school_set_published(p_school uuid, p_publish boolean)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_status public.school_status; v_problems text[];
BEGIN
  PERFORM public.require_school_admin(p_school);
  SELECT status INTO v_status FROM public.schools WHERE id = p_school FOR UPDATE;
  IF v_status = 'SUSPENDED' THEN
    RAISE EXCEPTION 'La escuela está suspendida: primero la tiene que reactivar la administración' USING ERRCODE = 'SC004';
  END IF;
  IF p_publish THEN
    v_problems := public.school_publish_problems(p_school);
    IF cardinality(v_problems) > 0 THEN
      RAISE EXCEPTION 'Falta completar: %', array_to_string(v_problems, '; ') USING ERRCODE = 'SC004';
    END IF;
    UPDATE public.schools SET status = 'PUBLISHED', published_at = coalesce(published_at, now()), updated_at = now() WHERE id = p_school;
  ELSE
    UPDATE public.schools SET status = 'DRAFT', updated_at = now() WHERE id = p_school;
  END IF;
  RETURN public.school_panel_json(p_school);
END;
$$;

-- Si deja de cumplir lo necesario estando publicada, vuelve a borrador (como los entrenadores)
CREATE OR REPLACE FUNCTION public.school_recheck_published(p_school uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE public.schools SET status = 'DRAFT', updated_at = now()
   WHERE id = p_school AND status = 'PUBLISHED' AND cardinality(public.school_publish_problems(p_school)) > 0;
END;
$$;

-- Crear o editar una división (Req. 4.1)
CREATE OR REPLACE FUNCTION public.school_save_division(
  p_school uuid, p_id uuid, p_name text, p_age_from int, p_age_to int, p_venue_id uuid, p_location text,
  p_monthly_fee int, p_capacity int, p_whatsapp text, p_is_active boolean, p_teacher_ids uuid[]
)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_id  uuid := p_id;
  v_loc text := btrim(coalesce(p_location, ''));
  v_teachers uuid[] := coalesce((SELECT array_agg(DISTINCT x) FROM unnest(p_teacher_ids) x), '{}');
BEGIN
  PERFORM public.require_school_admin(p_school);
  IF p_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.school_divisions WHERE id = p_id AND school_id = p_school) THEN
    RAISE EXCEPTION 'División no encontrada' USING ERRCODE = 'SC003';
  END IF;
  IF char_length(btrim(coalesce(p_name, ''))) NOT BETWEEN 2 AND 60 THEN
    RAISE EXCEPTION 'El nombre de la división tiene que tener entre 2 y 60 caracteres' USING ERRCODE = 'SC002';
  END IF;
  IF EXISTS (SELECT 1 FROM public.school_divisions WHERE school_id = p_school AND id IS DISTINCT FROM p_id
              AND lower(btrim(name)) = lower(btrim(p_name))) THEN
    RAISE EXCEPTION 'Ya hay una división con ese nombre' USING ERRCODE = 'SC002';
  END IF;
  IF (p_age_from IS NOT NULL AND p_age_from NOT BETWEEN 0 AND 99) OR (p_age_to IS NOT NULL AND p_age_to NOT BETWEEN 0 AND 99)
     OR (p_age_from IS NOT NULL AND p_age_to IS NOT NULL AND p_age_from > p_age_to) THEN
    RAISE EXCEPTION 'Revisá las edades: entre 0 y 99, y "desde" no puede ser mayor que "hasta"' USING ERRCODE = 'SC002';
  END IF;
  IF p_venue_id IS NULL AND char_length(v_loc) NOT BETWEEN 1 AND 200 THEN
    RAISE EXCEPTION 'Indicá dónde se entrena (hasta 200 caracteres)' USING ERRCODE = 'SC002';
  END IF;
  IF p_venue_id IS NOT NULL THEN
    SELECT public.venue_place_label(name, address, city) INTO v_loc FROM public.venues WHERE id = p_venue_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Ese complejo no existe' USING ERRCODE = 'SC002'; END IF;
  END IF;
  IF p_monthly_fee IS NULL OR p_monthly_fee NOT BETWEEN 1 AND 10000000 THEN
    RAISE EXCEPTION 'La cuota tiene que ser mayor que 0' USING ERRCODE = 'SC002';
  END IF;
  IF p_capacity IS NULL OR p_capacity NOT BETWEEN 1 AND 200 THEN
    RAISE EXCEPTION 'El cupo tiene que ser entre 1 y 200 alumnos' USING ERRCODE = 'SC002';
  END IF;
  IF NOT public.whatsapp_group_ok(btrim(coalesce(p_whatsapp, ''))) THEN
    RAISE EXCEPTION 'El grupo de WhatsApp tiene que ser un link de invitación (https://chat.whatsapp.com/...)' USING ERRCODE = 'SC002';
  END IF;
  IF EXISTS (SELECT 1 FROM unnest(v_teachers) x
              WHERE NOT EXISTS (SELECT 1 FROM public.school_teachers t WHERE t.id = x AND t.school_id = p_school)) THEN
    RAISE EXCEPTION 'Los profesores tienen que ser de esta escuela' USING ERRCODE = 'SC002';
  END IF;

  IF p_id IS NULL THEN
    INSERT INTO public.school_divisions (school_id, name, age_from, age_to, venue_id, location, monthly_fee, capacity,
                                         whatsapp_group_url, is_active)
    VALUES (p_school, btrim(p_name), p_age_from, p_age_to, p_venue_id, v_loc, p_monthly_fee, p_capacity,
            NULLIF(btrim(coalesce(p_whatsapp, '')), ''), coalesce(p_is_active, true))
    RETURNING id INTO v_id;
  ELSE
    UPDATE public.school_divisions
       SET name = btrim(p_name), age_from = p_age_from, age_to = p_age_to, venue_id = p_venue_id, location = v_loc,
           monthly_fee = p_monthly_fee, capacity = p_capacity, whatsapp_group_url = NULLIF(btrim(coalesce(p_whatsapp, '')), ''),
           is_active = coalesce(p_is_active, true), updated_at = now()
     WHERE id = p_id;
    DELETE FROM public.school_division_teachers WHERE division_id = p_id AND NOT (teacher_id = ANY (v_teachers));
  END IF;
  INSERT INTO public.school_division_teachers (division_id, teacher_id)
  SELECT v_id, x FROM unnest(v_teachers) x ON CONFLICT DO NOTHING;
  PERFORM public.school_recheck_published(p_school);
  RETURN public.school_panel_json(p_school);
END;
$$;

-- Borrar una división (Etapa 1: todavía no hay alumnos; la Etapa 2 la bloquea si tiene inscriptos)
CREATE OR REPLACE FUNCTION public.school_delete_division(p_division uuid)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_school uuid := (SELECT school_id FROM public.school_divisions WHERE id = p_division);
BEGIN
  IF v_school IS NULL THEN RAISE EXCEPTION 'División no encontrada' USING ERRCODE = 'SC003'; END IF;
  PERFORM public.require_school_admin(v_school);
  DELETE FROM public.school_divisions WHERE id = p_division;
  PERFORM public.school_recheck_published(v_school);
  RETURN public.school_panel_json(v_school);
END;
$$;

-- Horario semanal de una división (Req. 4.2): en punto o y media, sin pisarse dentro de la división
CREATE OR REPLACE FUNCTION public.school_save_schedule(p_division uuid, p_id uuid, p_day int, p_start text, p_end text)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_school uuid := public.school_of_division(p_division);
BEGIN
  IF v_school IS NULL THEN RAISE EXCEPTION 'División no encontrada' USING ERRCODE = 'SC003'; END IF;
  PERFORM public.require_school_admin(v_school);
  IF p_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.school_division_schedules WHERE id = p_id AND division_id = p_division) THEN
    RAISE EXCEPTION 'Horario no encontrado' USING ERRCODE = 'SC003';
  END IF;
  IF p_day IS NULL OR p_day NOT BETWEEN 0 AND 6 THEN
    RAISE EXCEPTION 'Elegí un día de la semana' USING ERRCODE = 'SC002';
  END IF;
  IF coalesce(p_start, '') !~ '^([01][0-9]|2[0-3]):(00|30)$' OR coalesce(p_end, '') !~ '^([01][0-9]|2[0-3]):(00|30)$' THEN
    RAISE EXCEPTION 'El horario tiene que empezar y terminar en punto o y media' USING ERRCODE = 'SC002';
  END IF;
  IF p_end <= p_start THEN
    RAISE EXCEPTION 'La hora de fin tiene que ser posterior a la de inicio' USING ERRCODE = 'SC002';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('school-schedules:' || p_division::text, 0));
  IF EXISTS (SELECT 1 FROM public.school_division_schedules
              WHERE division_id = p_division AND id IS DISTINCT FROM p_id AND day_of_week = p_day
                AND start_time < p_end AND p_start < end_time) THEN
    RAISE EXCEPTION 'Se pisa con otro horario de la misma división' USING ERRCODE = 'SC002';
  END IF;
  IF p_id IS NULL THEN
    INSERT INTO public.school_division_schedules (division_id, day_of_week, start_time, end_time)
    VALUES (p_division, p_day, p_start, p_end);
  ELSE
    UPDATE public.school_division_schedules SET day_of_week = p_day, start_time = p_start, end_time = p_end WHERE id = p_id;
  END IF;
  RETURN public.school_panel_json(v_school);
END;
$$;

CREATE OR REPLACE FUNCTION public.school_delete_schedule(p_id uuid)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_school uuid := (SELECT d.school_id FROM public.school_division_schedules h
                            JOIN public.school_divisions d ON d.id = h.division_id WHERE h.id = p_id);
BEGIN
  IF v_school IS NULL THEN RAISE EXCEPTION 'Horario no encontrado' USING ERRCODE = 'SC003'; END IF;
  PERFORM public.require_school_admin(v_school);
  DELETE FROM public.school_division_schedules WHERE id = p_id;
  PERFORM public.school_recheck_published(v_school);
  RETURN public.school_panel_json(v_school);
END;
$$;

-- Profesor de la lista (Req. 3). El usuario vinculado tiene que ser miembro de la escuela.
CREATE OR REPLACE FUNCTION public.school_save_teacher(
  p_school uuid, p_id uuid, p_first_name text, p_last_name text, p_photo_url text, p_phone text,
  p_member_user_id uuid, p_division_ids uuid[]
)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_id uuid := p_id;
  v_divs uuid[] := coalesce((SELECT array_agg(DISTINCT x) FROM unnest(p_division_ids) x), '{}');
BEGIN
  PERFORM public.require_school_admin(p_school);
  IF p_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.school_teachers WHERE id = p_id AND school_id = p_school) THEN
    RAISE EXCEPTION 'Profesor no encontrado' USING ERRCODE = 'SC003';
  END IF;
  IF char_length(btrim(coalesce(p_first_name, ''))) NOT BETWEEN 1 AND 60
     OR char_length(btrim(coalesce(p_last_name, ''))) NOT BETWEEN 1 AND 60 THEN
    RAISE EXCEPTION 'El nombre y el apellido son obligatorios (hasta 60 caracteres)' USING ERRCODE = 'SC002';
  END IF;
  IF NOT public.school_image_ok(p_school, btrim(coalesce(p_photo_url, ''))) THEN
    RAISE EXCEPTION 'La foto tiene que subirse desde la app' USING ERRCODE = 'SC002';
  END IF;
  IF char_length(btrim(coalesce(p_phone, ''))) > 30 THEN
    RAISE EXCEPTION 'Revisá el teléfono' USING ERRCODE = 'SC002';
  END IF;
  IF p_member_user_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.school_members WHERE school_id = p_school AND user_id = p_member_user_id) THEN
    RAISE EXCEPTION 'El usuario vinculado tiene que ser miembro de la escuela' USING ERRCODE = 'SC002';
  END IF;
  IF EXISTS (SELECT 1 FROM unnest(v_divs) x
              WHERE NOT EXISTS (SELECT 1 FROM public.school_divisions d WHERE d.id = x AND d.school_id = p_school)) THEN
    RAISE EXCEPTION 'Las divisiones tienen que ser de esta escuela' USING ERRCODE = 'SC002';
  END IF;
  IF p_id IS NULL THEN
    INSERT INTO public.school_teachers (school_id, first_name, last_name, photo_url, phone, member_user_id)
    VALUES (p_school, btrim(p_first_name), btrim(p_last_name), NULLIF(btrim(coalesce(p_photo_url, '')), ''),
            NULLIF(btrim(coalesce(p_phone, '')), ''), p_member_user_id)
    RETURNING id INTO v_id;
  ELSE
    UPDATE public.school_teachers
       SET first_name = btrim(p_first_name), last_name = btrim(p_last_name), photo_url = NULLIF(btrim(coalesce(p_photo_url, '')), ''),
           phone = NULLIF(btrim(coalesce(p_phone, '')), ''), member_user_id = p_member_user_id, updated_at = now()
     WHERE id = p_id;
    DELETE FROM public.school_division_teachers WHERE teacher_id = p_id AND NOT (division_id = ANY (v_divs));
  END IF;
  INSERT INTO public.school_division_teachers (division_id, teacher_id)
  SELECT x, v_id FROM unnest(v_divs) x ON CONFLICT DO NOTHING;
  RETURN public.school_panel_json(p_school);
END;
$$;

CREATE OR REPLACE FUNCTION public.school_delete_teacher(p_id uuid)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_school uuid := (SELECT school_id FROM public.school_teachers WHERE id = p_id);
BEGIN
  IF v_school IS NULL THEN RAISE EXCEPTION 'Profesor no encontrado' USING ERRCODE = 'SC003'; END IF;
  PERFORM public.require_school_admin(v_school);
  DELETE FROM public.school_teachers WHERE id = p_id;
  RETURN public.school_panel_json(v_school);
END;
$$;

-- Preguntas propias de la escuela (Req. 5.3): reemplaza la lista entera. [{ "text": "...", "required": true }]
CREATE OR REPLACE FUNCTION public.school_save_questions(p_school uuid, p_questions jsonb)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_n int;
BEGIN
  PERFORM public.require_school_admin(p_school);
  IF p_questions IS NULL OR jsonb_typeof(p_questions) <> 'array' THEN
    RAISE EXCEPTION 'Formato de preguntas inválido' USING ERRCODE = 'SC002';
  END IF;
  v_n := jsonb_array_length(p_questions);
  IF v_n > 10 THEN
    RAISE EXCEPTION 'Podés cargar hasta 10 preguntas' USING ERRCODE = 'SC002';
  END IF;
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(p_questions) q
              WHERE char_length(btrim(coalesce(q ->> 'text', ''))) NOT BETWEEN 1 AND 200) THEN
    RAISE EXCEPTION 'Cada pregunta tiene que tener entre 1 y 200 caracteres' USING ERRCODE = 'SC002';
  END IF;
  DELETE FROM public.school_questions WHERE school_id = p_school;
  INSERT INTO public.school_questions (school_id, text, required, position)
  SELECT p_school, btrim(q ->> 'text'), coalesce((q ->> 'required')::boolean, false), (o - 1)::smallint
    FROM jsonb_array_elements(p_questions) WITH ORDINALITY AS t(q, o);
  RETURN public.school_panel_json(p_school);
END;
$$;

CREATE OR REPLACE FUNCTION public.school_of_division(p_division uuid)
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT school_id FROM public.school_divisions WHERE id = p_division;
$$;

-- 10. Miembros e invitaciones (F3, F4, F30)
-- Invitar por DNI. Con cuenta: queda vinculada a esa persona. Sin cuenta: hace falta el email.
CREATE OR REPLACE FUNCTION public.school_invite_member(p_school uuid, p_dni text, p_email text, p_kind text)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_dni   text := regexp_replace(coalesce(p_dni, ''), '\D', '', 'g');
  v_email text := NULLIF(lower(btrim(coalesce(p_email, ''))), '');
  v_user  uuid;
BEGIN
  PERFORM public.require_school_admin(p_school);
  IF p_kind NOT IN ('ADMIN', 'TEACHER') THEN
    RAISE EXCEPTION 'Elegí si es administrador o profesor' USING ERRCODE = 'SC002';
  END IF;
  IF v_dni !~ '^[0-9]{6,15}$' THEN
    RAISE EXCEPTION 'Revisá el DNI (solo números, entre 6 y 15)' USING ERRCODE = 'SC002';
  END IF;
  IF v_email IS NOT NULL AND (char_length(v_email) > 200 OR v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$') THEN
    RAISE EXCEPTION 'Revisá el email' USING ERRCODE = 'SC002';
  END IF;
  SELECT id INTO v_user FROM public.profiles WHERE dni = v_dni;
  IF v_user IS NULL AND v_email IS NULL THEN
    RAISE EXCEPTION 'Ese DNI no tiene cuenta en la app: cargá también su email para mandarle la invitación' USING ERRCODE = 'SC002';
  END IF;
  IF v_user IS NOT NULL AND EXISTS (SELECT 1 FROM public.school_members WHERE school_id = p_school AND user_id = v_user) THEN
    RAISE EXCEPTION 'Esa persona ya es miembro de la escuela' USING ERRCODE = 'SC002';
  END IF;
  IF EXISTS (SELECT 1 FROM public.school_invitations WHERE school_id = p_school AND dni = v_dni AND status = 'PENDING') THEN
    RAISE EXCEPTION 'Ya hay una invitación pendiente para ese DNI' USING ERRCODE = 'SC002';
  END IF;
  INSERT INTO public.school_invitations (school_id, kind, dni, email, user_id, invited_by)
  VALUES (p_school, p_kind::public.school_member_kind, v_dni, v_email, v_user, auth.uid());
  RETURN public.school_panel_json(p_school);
END;
$$;

CREATE OR REPLACE FUNCTION public.school_cancel_invitation(p_id uuid)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_school uuid := (SELECT school_id FROM public.school_invitations WHERE id = p_id AND status = 'PENDING');
BEGIN
  IF v_school IS NULL THEN RAISE EXCEPTION 'Invitación no encontrada' USING ERRCODE = 'SC003'; END IF;
  PERFORM public.require_school_admin(v_school);
  UPDATE public.school_invitations SET status = 'CANCELLED', answered_at = now() WHERE id = p_id;
  RETURN public.school_panel_json(v_school);
END;
$$;

-- Quitar un miembro o cambiar su tipo. La escuela nunca queda sin administradores (Req. 2.4).
CREATE OR REPLACE FUNCTION public.school_set_member(p_school uuid, p_user uuid, p_kind text)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_current public.school_member_kind;
BEGIN
  PERFORM public.require_school_admin(p_school);
  PERFORM pg_advisory_xact_lock(hashtextextended('school-members:' || p_school::text, 0));
  SELECT kind INTO v_current FROM public.school_members WHERE school_id = p_school AND user_id = p_user;
  IF v_current IS NULL THEN RAISE EXCEPTION 'Miembro no encontrado' USING ERRCODE = 'SC003'; END IF;
  IF p_kind IS NOT NULL AND p_kind NOT IN ('ADMIN', 'TEACHER') THEN
    RAISE EXCEPTION 'Tipo de miembro inválido' USING ERRCODE = 'SC002';
  END IF;
  IF v_current = 'ADMIN' AND (p_kind IS NULL OR p_kind = 'TEACHER')
     AND (SELECT count(*) FROM public.school_members WHERE school_id = p_school AND kind = 'ADMIN') <= 1 THEN
    RAISE EXCEPTION 'La escuela tiene que tener al menos un administrador' USING ERRCODE = 'SC004';
  END IF;
  IF p_kind IS NULL THEN
    DELETE FROM public.school_members WHERE school_id = p_school AND user_id = p_user;
    UPDATE public.school_teachers SET member_user_id = NULL WHERE school_id = p_school AND member_user_id = p_user;
  ELSE
    UPDATE public.school_members SET kind = p_kind::public.school_member_kind WHERE school_id = p_school AND user_id = p_user;
  END IF;
  PERFORM public.school_recheck_published(p_school);
  RETURN public.school_panel_json(p_school);
END;
$$;

-- Invitaciones pendientes del usuario actual (por su cuenta o por su DNI, si se registró después)
CREATE OR REPLACE FUNCTION public.my_school_invitations()
RETURNS json LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(json_agg(json_build_object(
           'id', i.id, 'schoolId', s.id, 'schoolName', s.name, 'logoUrl', s.logo_url, 'kind', i.kind,
           'invitedBy', public.person_name(i.invited_by), 'createdAt', i.created_at) ORDER BY i.created_at DESC), '[]'::json)
    FROM public.school_invitations i JOIN public.schools s ON s.id = i.school_id
   WHERE i.status = 'PENDING'
     AND (i.user_id = auth.uid() OR (i.user_id IS NULL AND i.dni = (SELECT dni FROM public.profiles WHERE id = auth.uid())));
$$;

-- Aceptar o rechazar (Req. 2.3). Al aceptar queda como miembro del tipo invitado.
CREATE OR REPLACE FUNCTION public.school_answer_invitation(p_id uuid, p_accept boolean)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_me  uuid := auth.uid();
  v_dni text := (SELECT dni FROM public.profiles WHERE id = auth.uid());
  i     record;
BEGIN
  IF v_me IS NULL THEN RAISE EXCEPTION 'Iniciá sesión' USING ERRCODE = 'SC001'; END IF;
  SELECT * INTO i FROM public.school_invitations
   WHERE id = p_id AND status = 'PENDING' AND (user_id = v_me OR (user_id IS NULL AND dni = v_dni))
   FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Invitación no encontrada' USING ERRCODE = 'SC003'; END IF;
  UPDATE public.school_invitations
     SET status = CASE WHEN p_accept THEN 'ACCEPTED' ELSE 'REJECTED' END::public.school_invitation_status,
         user_id = v_me, answered_at = now()
   WHERE id = p_id;
  IF p_accept THEN
    INSERT INTO public.school_members (school_id, user_id, kind, added_by)
    VALUES (i.school_id, v_me, i.kind, i.invited_by)
    ON CONFLICT (school_id, user_id) DO NOTHING;
  END IF;
  RETURN public.my_school_invitations();
END;
$$;

-- Escuelas del usuario actual (para el contexto "Mi escuela")
CREATE OR REPLACE FUNCTION public.my_schools()
RETURNS json LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(json_agg(json_build_object('schoolId', s.id, 'name', s.name, 'logoUrl', s.logo_url,
           'status', s.status, 'kind', m.kind) ORDER BY s.name), '[]'::json)
    FROM public.school_members m JOIN public.schools s ON s.id = m.school_id
   WHERE m.user_id = auth.uid();
$$;

-- 11. Vista de cliente (Req. 14.1): solo escuelas publicadas
CREATE OR REPLACE FUNCTION public.search_schools(p_search text DEFAULT NULL, p_page int DEFAULT 1, p_size int DEFAULT 12)
RETURNS json LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_size int := least(greatest(coalesce(p_size, 12), 1), 50);
  v_page int := greatest(coalesce(p_page, 1), 1);
  v_q    text := lower(btrim(left(coalesce(p_search, ''), 100)));
BEGIN
  RETURN (
    WITH f AS (
      SELECT s.* FROM public.schools s
       WHERE s.status = 'PUBLISHED'
         AND (v_q = '' OR position(v_q IN lower(s.name)) > 0
              OR EXISTS (SELECT 1 FROM public.school_divisions d WHERE d.school_id = s.id AND d.is_active
                          AND position(v_q IN lower(d.location)) > 0))
    )
    SELECT json_build_object(
      'total', (SELECT count(*) FROM f),
      'items', coalesce((SELECT json_agg(json_build_object(
                 'schoolId', x.id, 'name', x.name, 'logoUrl', x.logo_url, 'description', x.description,
                 'sportName', (SELECT name FROM public.sports WHERE id = x.sport_id),
                 'divisions', (SELECT count(*) FROM public.school_divisions d WHERE d.school_id = x.id AND d.is_active),
                 'minFee', (SELECT min(public.school_final_fee(d.monthly_fee, x.commission_percent))
                              FROM public.school_divisions d WHERE d.school_id = x.id AND d.is_active),
                 'locations', coalesce((SELECT json_agg(DISTINCT d.location) FROM public.school_divisions d
                                         WHERE d.school_id = x.id AND d.is_active), '[]'::json),
                 'days', coalesce((SELECT json_agg(DISTINCT h.day_of_week) FROM public.school_division_schedules h
                                    JOIN public.school_divisions d ON d.id = h.division_id
                                   WHERE d.school_id = x.id AND d.is_active), '[]'::json))
               ORDER BY x.name)
          FROM (SELECT * FROM f ORDER BY name, id LIMIT v_size OFFSET (v_page - 1) * v_size) x), '[]'::json)
    )
  );
END;
$$;

-- Perfil público: publicada, o la ve por dentro un miembro o el admin general
CREATE OR REPLACE FUNCTION public.school_public_profile(p_school uuid)
RETURNS json LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT (public.school_is_public(p_school) OR public.can_see_school(p_school)) THEN
    RAISE EXCEPTION 'Esta escuela no está disponible' USING ERRCODE = 'SC003';
  END IF;
  RETURN (
    SELECT json_build_object(
      'schoolId', s.id, 'name', s.name, 'description', s.description, 'logoUrl', s.logo_url, 'phone', s.phone,
      'sportName', sp.name, 'status', s.status,
      'teachers', coalesce((SELECT json_agg(json_build_object(
          'id', t.id, 'firstName', t.first_name, 'lastName', t.last_name, 'photoUrl', t.photo_url,
          'divisions', coalesce((SELECT json_agg(d.name ORDER BY d.name) FROM public.school_division_teachers dt
                                   JOIN public.school_divisions d ON d.id = dt.division_id
                                  WHERE dt.teacher_id = t.id AND d.is_active), '[]'::json))
        ORDER BY t.last_name, t.first_name) FROM public.school_teachers t WHERE t.school_id = s.id), '[]'::json),
      'divisions', coalesce((SELECT json_agg(json_build_object(
          'id', d.id, 'name', d.name, 'ageFrom', d.age_from, 'ageTo', d.age_to, 'venueId', d.venue_id, 'location', d.location,
          'finalFee', public.school_final_fee(d.monthly_fee, s.commission_percent), 'capacity', d.capacity,
          'schedules', coalesce((SELECT json_agg(json_build_object('dayOfWeek', h.day_of_week, 'startTime', h.start_time,
                           'endTime', h.end_time) ORDER BY h.day_of_week, h.start_time)
                           FROM public.school_division_schedules h WHERE h.division_id = d.id), '[]'::json),
          'teachers', coalesce((SELECT json_agg(btrim(t.first_name || ' ' || t.last_name) ORDER BY t.last_name)
                                  FROM public.school_division_teachers dt JOIN public.school_teachers t ON t.id = dt.teacher_id
                                 WHERE dt.division_id = d.id), '[]'::json))
        ORDER BY coalesce(d.age_from, 0), d.name)
        FROM public.school_divisions d WHERE d.school_id = s.id AND d.is_active), '[]'::json)
    )
    FROM public.schools s JOIN public.sports sp ON sp.id = s.sport_id
    WHERE s.id = p_school
  );
END;
$$;

-- 12. Imágenes: bucket público "schools", carpeta = id de la escuela
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('schools', 'schools', true, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif'])
ON CONFLICT (id) DO NOTHING;

-- ¿El usuario actual administra la escuela de esta carpeta? (texto que no es uuid = no)
CREATE OR REPLACE FUNCTION public.can_upload_school_folder(p_folder text)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF public.is_admin() THEN RETURN true; END IF;
  RETURN public.my_school_kind(p_folder::uuid) = 'ADMIN';
EXCEPTION WHEN invalid_text_representation THEN
  RETURN false;
END;
$$;

DROP POLICY IF EXISTS schools_public_read ON storage.objects;
CREATE POLICY schools_public_read ON storage.objects FOR SELECT USING (bucket_id = 'schools');
DROP POLICY IF EXISTS schools_admin_insert ON storage.objects;
CREATE POLICY schools_admin_insert ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'schools' AND public.can_upload_school_folder((storage.foldername(name))[1]));
DROP POLICY IF EXISTS schools_admin_update ON storage.objects;
CREATE POLICY schools_admin_update ON storage.objects FOR UPDATE
  USING (bucket_id = 'schools' AND public.can_upload_school_folder((storage.foldername(name))[1]));
DROP POLICY IF EXISTS schools_admin_delete ON storage.objects;
CREATE POLICY schools_admin_delete ON storage.objects FOR DELETE
  USING (bucket_id = 'schools' AND public.can_upload_school_folder((storage.foldername(name))[1]));

-- 13. Email de invitación: lo manda un cron (fuera de la transacción). Marca antes de enviar: una sola vez.
CREATE OR REPLACE FUNCTION public.claim_school_invitation_emails(p_limit int DEFAULT 50)
RETURNS TABLE (invitation_id uuid, email text, first_name text, school_name text, kind text, invited_by text, has_account boolean)
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  WITH c AS (
    UPDATE public.school_invitations i SET email_sent_at = now()
     WHERE i.id IN (SELECT id FROM public.school_invitations
                     WHERE status = 'PENDING' AND email_sent_at IS NULL
                     ORDER BY created_at LIMIT least(greatest(coalesce(p_limit, 50), 1), 200)
                     FOR UPDATE SKIP LOCKED)
    RETURNING i.*
  )
  SELECT c.id, coalesce(p.email, c.email), p.first_name, s.name, c.kind::text, public.person_name(c.invited_by), c.user_id IS NOT NULL
    FROM c JOIN public.schools s ON s.id = c.school_id LEFT JOIN public.profiles p ON p.id = c.user_id;
$$;

-- 14. Cron del email de invitación (mismo esquema que la 060: secreto de Vault, sin claves en cron.job)
DO $$
DECLARE v_url text := 'https://olrmhtimfndshayvuowc.supabase.co/functions/v1/cron-school-invitations';
BEGIN
  IF NOT EXISTS (SELECT 1 FROM vault.secrets WHERE name = 'cron_secret') THEN
    RAISE EXCEPTION 'Falta el secreto cron_secret en Vault';
  END IF;
  PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname = 'cron-school-invitations';
  PERFORM cron.schedule('cron-school-invitations', '*/5 * * * *', format(
    $cmd$SELECT net.http_post(
  url := %L,
  headers := jsonb_build_object(
    'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'cron_secret'),
    'Content-Type', 'application/json'),
  timeout_milliseconds := 5000
)$cmd$, v_url));
END $$;

-- 15. Permisos
DO $$
DECLARE f text;
BEGIN
  -- Internas: nadie las llama por la API
  FOREACH f IN ARRAY ARRAY[
    'school_panel_json(uuid)', 'school_publish_problems(uuid)', 'school_recheck_published(uuid)',
    'require_school_admin(uuid)', 'require_school_member(uuid)', 'school_division_fill_venue()',
    'claim_school_invitation_emails(int)'
  ] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION public.%s FROM PUBLIC, anon, authenticated', f);
  END LOOP;
  EXECUTE 'GRANT EXECUTE ON FUNCTION public.claim_school_invitation_emails(int) TO service_role';

  -- Las usan las políticas y el storage: solo devuelven sí/no o un id
  FOREACH f IN ARRAY ARRAY['my_school_kind(uuid)', 'school_is_public(uuid)', 'can_see_school(uuid)',
                           'school_of_division(uuid)', 'can_upload_school_folder(text)'] LOOP
    EXECUTE format('GRANT EXECUTE ON FUNCTION public.%s TO anon, authenticated', f);
  END LOOP;

  -- Usuario con sesión (cada una valida permisos adentro)
  FOREACH f IN ARRAY ARRAY[
    'admin_create_school(text, text, uuid, text, numeric, text)', 'admin_set_school_money(uuid, numeric, text)',
    'admin_set_school_status(uuid, boolean, text)', 'admin_schools(text, text, int, int)',
    'school_my_panel(uuid)', 'school_update_profile(uuid, text, text, text, text, text)', 'school_set_published(uuid, boolean)',
    'school_save_division(uuid, uuid, text, int, int, uuid, text, int, int, text, boolean, uuid[])', 'school_delete_division(uuid)',
    'school_save_schedule(uuid, uuid, int, text, text)', 'school_delete_schedule(uuid)',
    'school_save_teacher(uuid, uuid, text, text, text, text, uuid, uuid[])', 'school_delete_teacher(uuid)',
    'school_save_questions(uuid, jsonb)', 'school_invite_member(uuid, text, text, text)', 'school_cancel_invitation(uuid)',
    'school_set_member(uuid, uuid, text)', 'my_school_invitations()', 'school_answer_invitation(uuid, boolean)', 'my_schools()'
  ] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION public.%s FROM PUBLIC, anon', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION public.%s TO authenticated', f);
  END LOOP;

  -- Públicas
  FOREACH f IN ARRAY ARRAY['search_schools(text, int, int)', 'school_public_profile(uuid)'] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION public.%s FROM PUBLIC', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION public.%s TO anon, authenticated', f);
  END LOOP;
END $$;

NOTIFY pgrst, 'reload schema';
