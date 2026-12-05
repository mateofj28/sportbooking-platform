# Diseño — Escuela de fútbol

Mismo patrón que `entrenadores`: la base manda (funciones `SECURITY DEFINER`, nada de escritura directa), el
frontend presenta. Nombres internos en inglés (`school_*`), textos en español.

## 1. Tablas (resumen)

| Tabla | Columnas principales | Notas |
|---|---|---|
| `schools` | id, name, slug, description, logo_url, sport_id, phone, whatsapp_group_url, status (`school_status`: DRAFT / PUBLISHED / SUSPENDED), suspended_reason, commission_percent (default 10), first_fee_mode (`FULL` / `PRORATED`), created_by, timestamps | Solo la crea el admin general |
| `school_members` | school_id, user_id, kind (`ADMIN` / `TEACHER`), added_by, created_at | PK (school_id, user_id). La escuela siempre tiene ≥ 1 ADMIN (trigger) |
| `school_invitations` | id, school_id, kind, dni, email, user_id (si tiene cuenta), status (PENDING / ACCEPTED / REJECTED / CANCELLED), invited_by, timestamps | Única pendiente por (school, dni) |
| `school_teachers` | id, school_id, first_name, last_name, photo_url, phone, member_user_id (opcional) | Lista pública |
| `school_divisions` | id, school_id, name, age_from, age_to, venue_id (FK venues, SET NULL), location, monthly_fee, capacity, whatsapp_group_url, is_active | `location` la arma la base si hay venue (como `trainer_slots`, 077) |
| `school_division_teachers` | division_id, teacher_id | M:N |
| `school_division_schedules` | id, division_id, day_of_week, start_time, end_time | :00/:30, sin solaparse por división |
| `school_questions` | id, school_id, text, required, position | Máx. 10 por escuela |
| `students` | id, guardian_id (FK profiles), first_name, last_name, birth_date, dni (UNIQUE, P6), emergency_name, emergency_phone, timestamps | Hijos del adulto responsable |
| `school_enrollments` | id, school_id, student_id, division_id, requested_division_id, status (PENDING / WAITLIST / ACTIVE / REJECTED / WITHDRAWN / DROPPED), answers (jsonb), hold_amount, auto_pay (bool), requested_at, decided_at, decided_by, dropped_at, dropped_by, reject_reason | Un vigente por (school, student) — índice único parcial |
| `school_fees` | id, enrollment_id, period (date, día 1 del mes), base_amount, commission_amount, total_amount, due_date (día 10), status (PENDING / PAID / OVERDUE / VOID), paid_at, attempts | UNIQUE (enrollment_id, period) |
| `school_classes` | id, division_id, schedule_id, date, status (NORMAL / SUSPENDED), suspend_reason, activity, activity_shared, activity_by | UNIQUE (schedule_id, date); se crea al abrirla |
| `school_attendance` | class_id, enrollment_id, status (PRESENT / ABSENT / EXCUSED), marked_by, marked_at | PK (class_id, enrollment_id); corregible |
| `school_observations` | id, enrollment_id, author_id, body, shared, created_at, edited_at | |
| `school_ledger` | id, school_id, kind (FEE_CREDIT / SETTLEMENT), amount, fee_id, commission, created_at | Inmutable, como `trainer_ledger` |
| `school_payout_requests`, `school_settlements` | igual que entrenadores (069) | Bucket `settlement-receipts/schools/<id>/` |
| `guardian_seen` | user_id, last_seen_at | Para el punto azul del padre |

## 2. Dinero

- Billetera: nuevos tipos en `wallet_tx_kind`: **`SCHOOL_HOLD`** (−, al postular), **`SCHOOL_HOLD_REFUND`** (+, rechazo,
  retiro o diferencia al aprobar), **`SCHOOL_FEE_PAYMENT`** (−, cuotas mensuales). Al aprobar, lo retenido **pasa a ser
  el pago** de la primera cuota (sin movimiento nuevo salvo la diferencia).
- Comisión según P1. Montos enteros (comisión redondeada al peso).
- Al pagar (aprobación o cuota): `school_ledger` FEE_CREDIT por la parte de la escuela, en la misma transacción.
- `verify` de Balances (057): "gastado" suma cuotas pagadas + retenido vigente; "pagado a escuelas" y "pendiente".

## 3. Funciones (principales)

| Función | Quién | Qué hace |
|---|---|---|
| `admin_create_school`, `admin_update_school`, `admin_set_school_status`, `admin_set_school_commission` | Admin general | Alta, edición, publicar/suspender, comisión y modo de primera cuota |
| `school_invite_member(p_school, p_dni, p_email, p_kind)`, `school_answer_invitation(p_id, p_accept)`, `school_remove_member` | Admin de la escuela / invitado | F4 |
| `school_save_division`, `school_save_schedule`, `school_delete_schedule`, `school_save_teacher`, `school_save_questions` | Admin de la escuela | Estructura |
| `guardian_save_student` | Padre | Hijos (solo los propios) |
| `school_apply(p_student, p_division, p_answers, p_expected_total)` | Padre | Retiene y crea PENDING o WAITLIST |
| `school_withdraw(p_enrollment)` | Padre | Devuelve lo retenido |
| `school_decide(p_enrollment, p_approve, p_division, p_reason)` | Admin de la escuela | Aprueba (cobra, prorratea, acredita) o rechaza (devuelve). Bloquea la división (`FOR UPDATE`) para el cupo |
| `school_move_student`, `school_drop` | Escuela / padre (drop) | F19, F20 |
| `school_pay_fee(p_fee, p_expected_total)`, `school_set_auto_pay` | Padre | Pago manual / elegir automático |
| `school_generate_fees()`, `school_autopay_fees()`, `school_mark_overdue()` | pg_cron (SYSTEM) | Día 1 genera; días 1–10 cobra automáticos; día 11 vence. Idempotentes |
| `school_open_class(p_schedule, p_date)`, `school_mark_attendance`, `school_save_activity`, `school_suspend_class` | Admin / profesor (asistencia y actividad) | Seguimiento |
| `school_save_observation`, `school_delete_observation` | Admin / profesor | Observaciones |
| `school_panel`, `school_students`, `school_stats` | Miembros | Lecturas del panel |
| `search_schools`, `school_public_profile` | Público | Vista de cliente |
| `my_students`, `my_school_feed`, `my_school_alerts` | Padre | Hijos, seguimiento compartido, cartel y punto azul |
| `request_school_payout`, `pay_school`, `reject_school_payout`, `admin_school_balances`, `admin_school_students` | Escuela / admin general | Pagos y estadísticas del admin |

Helper `require_school_member(p_school, p_kinds)` en todas las funciones de la escuela.

## 4. Emails (Edge Function `school-notify` + `_shared/email.ts`)

Disparados desde las funciones por una cola (`school_email_queue`) que procesa un cron, como `cron-notify-price-changes`:
así el email nunca va dentro de la transacción y no se duplica.

## 5. Pantallas

**Vista de cliente**
- `/escuelas` (navegación "Escuela de fútbol"): buscador con tarjetas (mismo estilo que Entrenadores).
- `/escuelas/[id]`: perfil (logo, descripción, profes, divisiones con horarios, lugar con `VenueProfileModal`, cuota,
  cupos) + "Postular a mi hijo".
- `/mis-alumnos`: hijos, postulaciones, inscripciones, cuotas (Pagar, automático/manual), seguimiento compartido,
  grupos de WhatsApp, cartel de avisos.

**Panel "Mi escuela"** (`/dashboard/school/...`, selector si administra varias)
- Inicio (resumen y avisos), Divisiones (con horarios), Profesores, Miembros (invitaciones), Postulaciones y lista de
  espera, Alumnos (por división, al día / vencida, baja, cambio de división), Clases (asistencia, actividad,
  suspender), Observaciones, Billetera (saldo y solicitud de pago), Estadísticas, Configuración (preguntas, WhatsApp).
- El profesor solo ve Clases y Alumnos (lectura) con asistencia y observaciones.

**Admin general**
- Escuelas (alta, detalle, comisión, modo de primera cuota, suspender), Estadísticas → Escuelas, Créditos →
  Solicitudes de pago → **Escuelas**, Balances.

## 6. Navegación

- `lib/navigation.ts`: "Escuela de fútbol" `available: true` → `/escuelas`; "Mis alumnos" en el grupo Mi cuenta.
- Navbar: "Mi escuela" para quien sea miembro de alguna escuela (además de "Panel de administración" / "Mi panel").
