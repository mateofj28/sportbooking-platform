# Alumnos del entrenador y mensaje por WhatsApp: diseño

La base decide quiénes son los alumnos; el frontend solo arma el link de WhatsApp.

## Base de datos (migración 076)

- `trainer_students(p_search)`: función `SECURITY DEFINER`, solo `authenticated` y exige rol TRAINER
  (`require_trainer()`). Devuelve por alumno: `studentId`, `firstName`, `lastName`, `avatarUrl`, `phone`,
  `completedClasses`, `lastClassAt`. Alumno = clase pagada, no cancelada y terminada con ese entrenador.
  Sin DNI ni email.
- La 076 elimina lo de la 075: tabla `trainer_messages`, `trainer_is_student`, `trainer_message_check`,
  `send_trainer_message(_all)`, `trainer_student_messages`, `trainer_edit_message`, `trainer_delete_message`,
  `my_trainer_messages`, `mark_trainer_messages_seen`.

## Backend

- No hay Edge Function ni email: se borró `send-trainer-message` y `sendTrainerMessage` de `_shared/email.ts`.

## Frontend

- `lib/whatsapp.ts`: `whatsappNumber(phone)` (solo dígitos; Argentina: agrega el `9` tras el `54` si el número tiene
  12 dígitos) y `whatsappUrl(phone, text)` → `https://wa.me/<número>?text=<texto>`.
- `hooks/use-trainer-students.ts`: `useTrainerStudents(search)`.
- `/dashboard/trainer/students`: tabla con búsqueda por nombre; el botón "WhatsApp" abre un modal con el texto
  (opcional, `trainerMessageSchema`, hasta 500) y "Abrir WhatsApp" hace `window.open(url, "_blank", "noopener,noreferrer")`.
  Sin teléfono: "Sin teléfono" y botón deshabilitado.
- Se quitó `/mensajes` y su entrada en `lib/navigation.ts`.

## Fuera de alcance

- Enviar desde la app (API oficial de WhatsApp Business): tiene costo por mensaje y plantillas aprobadas.
- Saber si se envió o se leyó, y "mensaje a todos".
