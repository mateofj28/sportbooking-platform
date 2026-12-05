# Tareas — Escuela de fútbol

> P1 a P6 respondidas (F16, F27 a F31). Falta P7 (afecta la Etapa 2, no la 1).
> Cada etapa: migración probada en `BEGIN…ROLLBACK`, aplicada, tipos regenerados, `tsc` + `next build`,
> commit y push a `origin` y `sportarg`, y `negocio.md` actualizado.

## Etapa 1 — Escuela y estructura (sin dinero)
- [ ] 1.1 Migración: `schools`, `school_members`, `school_invitations`, `school_teachers`, `school_divisions`,
      horarios, profesores por división, preguntas; RLS y helper `require_school_member`
- [ ] 1.2 Funciones del admin general (alta, edición, estados, comisión, modo de primera cuota)
- [ ] 1.3 Invitaciones por DNI (aceptar / rechazar) + email de invitación
- [ ] 1.4 Funciones de la escuela: divisiones, horarios, profesores, preguntas, WhatsApp
- [ ] 1.5 Admin general: pantalla Escuelas (lista, alta, detalle)
- [ ] 1.6 Panel "Mi escuela": selector, Divisiones, Profesores, Miembros, Configuración
- [ ] 1.7 Vista de cliente: `/escuelas` y `/escuelas/[id]` (solo lectura)

## Etapa 2 — Alumnos, postulación y primera cuota
- [ ] 2.1 Migración: `students`, `school_enrollments`, tipos nuevos de billetera, `school_ledger`
- [ ] 2.2 `guardian_save_student`, `school_apply` (retención), `school_withdraw`, `school_decide` (cobro, prorrateo,
      acreditación, cupo con bloqueo), `school_move_student`, `school_drop`
- [ ] 2.3 Pantallas: `/mis-alumnos` (hijos, postular, retirar, baja) y panel Postulaciones / Lista de espera / Alumnos
- [ ] 2.4 Emails: postulación nueva, aprobada, rechazada

## Etapa 3 — Cuotas mensuales
- [ ] 3.1 Migración: `school_fees`; crons `school_generate_fees` (día 1), `school_autopay_fees` (1–10),
      `school_mark_overdue` (11) — idempotentes
- [ ] 3.2 `school_pay_fee` (con `expected_total`), `school_set_auto_pay`
- [ ] 3.3 Pantallas: cuotas en `/mis-alumnos`, "No está al día" en el panel, cartel + punto azul
- [ ] 3.4 Emails: cuota generada, por vencer, vencida

## Etapa 4 — Seguimiento
- [ ] 4.1 Migración: `school_classes`, `school_attendance`, `school_observations`
- [ ] 4.2 Funciones: abrir clase, asistencia (corregible), actividad, suspender clase, observaciones
- [ ] 4.3 Pantallas: Clases (asistencia y actividad), Observaciones; seguimiento compartido para el padre
- [ ] 4.4 Emails: observación / actividad compartida, clase suspendida

## Etapa 5 — Dinero de la escuela y estadísticas
- [ ] 5.1 Pagos a pedido: solicitudes, pagar, rechazar; Créditos → Solicitudes de pago → Escuelas; Historial global
- [ ] 5.2 Balances: "Pagado a escuelas", "Pendiente de pagar a escuelas", verificación 057 cuadrando
- [ ] 5.3 Estadísticas de la escuela y del admin general (cantidad y listado de alumnos)
- [ ] 5.4 Plan de pruebas en `docs/` y verificación de dominio de Resend antes de lanzar
