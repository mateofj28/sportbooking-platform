-- ============================================================
-- 111 · Avisos "Reserva pagada" que decían ($0)
-- La Edge Function mark-paid no traía el precio base al armar el aviso (corregido en la función). Acá se
-- reparan los avisos ya emitidos con el precio base real de cada reserva.
-- ============================================================
UPDATE public.notifications n
   SET body = regexp_replace(n.body, '\(\$0\)\.$', '($' || to_char(b.base_price, 'FM999,999,999') || ').'),
       data = jsonb_set(coalesce(n.data, '{}'::jsonb), '{base}', to_jsonb(b.base_price::numeric))
  FROM public.bookings b
 WHERE n.type = 'BOOKING_PAID' AND n.booking_id = b.id
   AND n.body ~ '\(\$0\)\.$' AND b.base_price > 0;
