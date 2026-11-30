# Alumnos y mensajes del entrenador: diseño

Sigue el patrón de `entrenadores`: la base manda (funciones `SECURITY DEFINER`, nunca escritura directa de tablas),
el frontend solo presenta.

## Base de datos (migración 075)

Tabla `trainer_messages`:

| Columna | Tipo | Notas |
|---|---|---|
| id | uuid PK | |
| trainer_id | uuid FK trainers | quien escribe |
| student_id | uuid FK profiles | destinatario |
| body | text NOT NULL | CHECK `char_length(btrim(body)) BETWEEN 1 AND 500` |
| batch_id | uuid | NULL = individual; igual en los mensajes de un "a todos" |
| created_at | timestamptz DEFAULT now() | |
| edited_at | timestamptz | se setea al editar |
| seen_at | timestamptz | primera vez que lo vio el alumno (se borra al editar) |

Índices: `(trainer_id, student_id, created_at)` y `(student_id, created_at)`. Parcial `(student_id) WHERE seen_at IS NULL`.

RLS: SELECT permitido solo a `student_id = auth.uid()` o al entrenador dueño (`trainer_id` de su perfil).
Sin INSERT/UPDATE/DELETE directos. Admin y admin de sede sin acceso (ni siquiera de lectura).

Definición de alumno (función `trainer_is_student(trainer, student)`): existe una `class_bookings` del alumno, de una clase
del entrenador, con `payment_status = 'PAID'`, `status <> 'CANCELLED'` y `end <= now()` (misma regla de "Completada" que `classChip`).

Funciones RPC (todas validan que el usuario autenticado es el entrenador / el alumno):

- `trainer_students(p_search text)`: alumnos con `name, avatarUrl, completedClasses, lastClassAt, messagesSent`. Sin datos de contacto.
- `trainer_student_messages(p_student uuid)`: historial con `seenAt`, `editedAt`, `batchId`.
- `trainer_send_message(p_student uuid, p_body text)`: exige alumno válido y entrenador no suspendido.
- `trainer_send_message_all(p_body text)`: inserta una fila por alumno con un `batch_id`; devuelve cuántos recibieron. Si no hay alumnos, error claro.
- `trainer_edit_message(p_id uuid, p_body text)`: solo el autor; setea `edited_at` y limpia `seen_at`.
- `trainer_delete_message(p_id uuid)`: solo el autor; borrado real.
- `my_trainer_messages()`: del alumno, con datos públicos del entrenador (nombre, foto). Sigue funcionando con el entrenador suspendido.
- `my_unread_trainer_messages()`: conteo para el punto azul.
- `mark_trainer_messages_seen()`: marca como vistos los del alumno (`seen_at = now()` donde es NULL). Idempotente.

Zona horaria: fechas se muestran en hora AR en el frontend (`formatDateTimeAr`); en la base solo instantes.

## Frontend

- Menú: `PANEL_MENU` en `admin-sidebar.tsx`, ítem "Alumnos" (`/dashboard/trainer/students`), rol `TRAINER`. El layout ya restringe por rol.
- `hooks/use-trainer-messages.ts`: queries y mutaciones con la misma convención que `use-classes.ts` (`rpc`, invalidación de claves).
- Pantalla del entrenador: `DataTable` con la lista; botón "Mensaje" por fila abre un modal con el historial (con "Visto" / "No visto", editar y borrar) y el campo para escribir con contador `n/500`. Botón superior "Mensaje a todos" con confirmación que indica a cuántos alumnos llega.
- Pantalla del cliente: `/mensajes` ("Mensajes de mis entrenadores"), lista de tarjetas planas. Al abrirla se llama `mark_trainer_messages_seen`. Acceso desde el menú "Más" del navbar y el bottom-nav, con punto azul si hay sin ver (polling de 30 s, como las notificaciones).
- Validación Zod `trainerMessageSchema` (1 a 500) replicando el CHECK.
- Sin Edge Functions: no hay emails ni servicios externos. Es todo SQL.

## Casos límite

- Mensaje a todos con 0 alumnos: no inserta, avisa.
- Dos envíos seguidos rápidos: son dos mensajes; no hay deduplicación (se muestra confirmación antes de enviar a todos).
- Un alumno que se borra: `ON DELETE CASCADE` sobre `student_id`.
- Entrenador suspendido: `trainer_send_message*` y `trainer_edit_message` rechazan; la lectura y borrado siguen permitidos.
- Editar un mensaje de un "a todos" afecta solo ese mensaje.
