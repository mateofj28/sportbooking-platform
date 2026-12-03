# Alumnos del entrenador y mensaje por WhatsApp: tareas

- [x] 1. Migración 075 (mensajes guardados en la app): hecha y luego reemplazada por la 076
- [x] 2. Migración 076: se quitan tabla, funciones, Edge Function y email de mensajes; `trainer_students` devuelve el teléfono
- [x] 3. Aplicar la 076 en Supabase y borrar la Edge Function `send-trainer-message` (copia de los 2 mensajes de prueba fuera del repo)
- [x] 4. `lib/whatsapp.ts` (link `wa.me`), `hooks/use-trainer-students.ts` y pantalla `/dashboard/trainer/students`
- [x] 5. Quitar `/mensajes`, su acceso en la navegación del cliente y `sendTrainerMessage` del email
- [x] 6. Regenerar tipos, `tsc` y `next build`
- [x] 7. Actualizar `negocio.md`
- [ ] 8. Probar en un celular real: abrir WhatsApp desde la fila de un alumno con teléfono argentino
