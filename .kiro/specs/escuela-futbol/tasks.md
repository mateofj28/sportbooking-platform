# Tareas — Escuela de fútbol

> Todas las preguntas respondidas (F1 a F32).
> Cada etapa: migración probada en `BEGIN…ROLLBACK`, aplicada, tipos regenerados, `tsc` + `next build`,
> commit y push a `origin` y `sportarg`, y `negocio.md` actualizado.

## Etapa 1 — Escuela y estructura (sin dinero)
- [x] 1.1 Migración 086: `schools`, `school_members`, `school_invitations`, `school_teachers`, `school_divisions`,
      horarios, profesores por división, preguntas; RLS y helpers `require_school_admin` / `require_school_member`
- [x] 1.2 Funciones del admin general (alta, estados, comisión, modo de primera cuota, lista)
- [x] 1.3 Invitaciones por DNI (aceptar / rechazar) + email de invitación (`cron-school-invitations`)
- [x] 1.4 Funciones de la escuela: perfil, publicar, divisiones, horarios, profesores, preguntas, WhatsApp
- [x] 1.5 Admin general: pantalla Escuelas (lista, alta, detalle con pestaña Administración)
- [x] 1.6 Panel "Mi escuela": selector, Divisiones, Profesores, Miembros, Perfil, Preguntas (`usePanelAccess`)
- [x] 1.7 Vista de cliente: `/escuelas`, `/escuelas/[id]` (solo lectura) y `/mis-escuelas` (invitaciones)
- [ ] 1.8 Probar en pantalla el flujo completo (crear, invitar, aceptar, armar, publicar, ver como cliente)

## Etapa 2 — Alumnos, postulación y primera cuota
- [x] 2.1 Migraciones 087/088: `students`, `school_enrollments`, `school_fees`, `school_ledger`, tipos de billetera,
      Balances (gastado / jugado / pendiente a escuelas)
- [x] 2.2 `guardian_save_student`, `school_apply` (retención), `school_withdraw`, `school_decide` (cobro, prorrateo,
      diferencia, acreditación, cupo con bloqueo), `school_move_student`, `school_drop`
- [x] 2.3 Pantallas: `/mis-alumnos`, postular desde `/escuelas/[id]`, panel Postulaciones y Alumnos
- [x] 2.4 Emails: postulación nueva, aprobada, rechazada, faltan créditos
- [ ] 2.5 Probar en pantalla (postular, aprobar proporcional, lista de espera, rechazar, retirar, baja)

## Etapa 3 — Cuotas mensuales
- [x] 3.1 Migración 089: `school_fees_daily` (genera día 1, cobro automático 1–10, recordatorio, vence el 11), pg_cron cada hora
- [x] 3.2 `school_pay_fee` (con `expected_total`), `school_set_auto_pay`, `my_school_alerts`
- [x] 3.3 Pantallas: cuotas y Pagar en `/mis-alumnos`, cobro automático, "No está al día" en el panel, cartel + punto azul
- [x] 3.4 Emails: cuota generada, por vencer, vencida, cobrada automáticamente
- [ ] 3.5 Ver en producción la primera corrida del día 1 (enero) y que lleguen los emails

## Etapa 4 — Seguimiento
- [x] 4.1 Migración 090: `school_classes`, `school_attendance`, `school_observations`, `school_feed_seen`
- [x] 4.2 Funciones: abrir clase, asistencia (corregible), actividad, suspender clase, observaciones
- [x] 4.3 Pantallas: Clases (asistencia y actividad), Seguimiento del alumno; novedades para el padre en Mis alumnos
- [x] 4.4 Emails: observación / actividad compartida, clase suspendida
- [ ] 4.5 Probar en pantalla (tomar asistencia, corregirla, compartir actividad y observación, suspender, ver como padre)

## Etapa 5 — Dinero de la escuela y estadísticas
- [x] 5.1 Pagos a pedido (migraciones 091/092): solicitudes, pagar, rechazar; Créditos → Solicitudes de pago →
      Escuelas; Historial global; Billetera de la escuela; emails de pago y rechazo
- [x] 5.2 Balances: "Pagado a escuelas", "Pendiente de pagar a escuelas", verificación 057 cuadrando
- [x] 5.3 Estadísticas de la escuela y del admin general (cantidad y listado de alumnos)
- [x] 5.4 Plan de pruebas en `docs/pruebas-escuelas.md` (etapas 1 a 5)
- [ ] 5.5 Probar en pantalla (plan de pruebas, sección 5)
- [ ] 5.6 Verificar el dominio de Resend antes de lanzar
