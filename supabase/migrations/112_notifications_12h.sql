-- ============================================================
-- 112 · Horas de los avisos en formato 12 h ("9:00 pm"), nunca "21:00" ni "p. m."
-- Las Edge Functions ya emiten así (clock12 / arTime). Acá se reparan los avisos ya emitidos.
-- ============================================================

-- "21:00" -> "9:00 pm"
CREATE OR REPLACE FUNCTION public.clock12(p_hhmm text)
RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT (CASE WHEN (split_part(p_hhmm, ':', 1)::int % 24) % 12 = 0 THEN 12 ELSE (split_part(p_hhmm, ':', 1)::int % 24) % 12 END)::text
         || ':' || lpad(split_part(p_hhmm, ':', 2), 2, '0')
         || CASE WHEN (split_part(p_hhmm, ':', 1)::int % 24) < 12 THEN ' am' ELSE ' pm' END;
$$;

-- Turnos fijos: "los martes de 21:00 a 22:00 (8 fechas)"
UPDATE public.notifications n
   SET body = replace(n.body,
         'de ' || substring(n.body from 'de (\d{1,2}:\d{2}) a ') || ' a ' || substring(n.body from ' a (\d{1,2}:\d{2}) \('),
         'de ' || public.clock12(substring(n.body from 'de (\d{1,2}:\d{2}) a ')) || ' a ' || public.clock12(substring(n.body from ' a (\d{1,2}:\d{2}) \('))),
       data = CASE WHEN n.data ? 'horario'
                   THEN jsonb_set(n.data, '{horario}', to_jsonb(
                          public.clock12(substring(n.body from 'de (\d{1,2}:\d{2}) a ')) || ' - ' ||
                          public.clock12(substring(n.body from ' a (\d{1,2}:\d{2}) \('))))
                   ELSE n.data END
 WHERE n.type = 'RECURRING_CREATED'
   AND n.body ~ 'de \d{1,2}:\d{2} a \d{1,2}:\d{2} \(';

-- Resto: "9:00 p. m." -> "9:00 pm" (texto y datos)
UPDATE public.notifications
   SET body = replace(replace(body, ' p. m.', ' pm'), ' a. m.', ' am'),
       data = CASE WHEN data IS NULL THEN NULL
                   ELSE replace(replace(data::text, ' p. m.', ' pm'), ' a. m.', ' am')::jsonb END
 WHERE body ~ '(p|a)\. m\.' OR data::text ~ '(p|a)\. m\.';

NOTIFY pgrst, 'reload schema';
