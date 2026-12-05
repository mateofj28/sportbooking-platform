# Requisitos — Escuela de fútbol

## Introducción

SportBooking suma **escuelas de fútbol** (escuelitas). Una escuela tiene divisiones con horarios, lugar, cuota mensual
y cupo; los padres (adulto responsable) inscriben a sus hijos y pagan la cuota con créditos. La escuela controla a sus
alumnos: los ubica en su división, toma asistencia, carga la actividad del día y escribe observaciones.

Se apoya en lo que ya existe: billetera de créditos (único medio de pago), comisión de la empresa, pagos a pedido
(como complejos y entrenadores), complejos registrados (lugar vinculado, como las franjas de entrenadores), hora de
Argentina, emails por Resend y el panel `/dashboard`.

### Decisiones tomadas con el cliente

| # | Tema | Decisión |
|---|---|---|
| F1 | Alta | La escuela la crea **el admin general** (se arma junto con el dueño). No hay registro abierto de escuelas. |
| F2 | Perfiles | **Sin rol nuevo.** Una persona es cliente y además puede ser **administrador** o **profesor** de una o más escuelas (y también entrenador). Pertenecer a una escuela habilita el contexto **"Mi escuela"**. |
| F3 | Administradores | Una escuela puede tener **varios** administradores y una persona administrar **varias** escuelas. |
| F4 | Sumar miembros | Se busca por **DNI**. Si tiene cuenta: aviso en la app y por email, y **tiene que aceptar**. Si no tiene cuenta: invitación por **email** para registrarse; al registrarse con ese DNI ve la invitación y la acepta. |
| F5 | Profesores | Lista pública que maneja el administrador (nombre, foto, divisiones), con o sin usuario. El profesor **con usuario** ve **todas las divisiones** de su escuela y solo **toma asistencia y escribe observaciones**. Todo lo demás es del administrador. |
| F6 | Alumno | Lo carga un **adulto responsable** (el que lo registró, uno solo) desde su cuenta: nombre, apellido, fecha de nacimiento, **DNI** y **contacto de emergencia**, más las **preguntas propias** de cada escuela. |
| F7 | Divisiones | Las crea la escuela: nombre, **rango de edad informativo** (no se valida), lugar, horarios semanales, cuota mensual y cupo. |
| F8 | Lugar | Complejo registrado (vinculado, se actualiza solo) u otro lugar escrito a mano. **No se bloquean canchas**: eso lo arreglan la escuela y el complejo por fuera. |
| F9 | Inscripción | El padre **postula** a su hijo a una escuela (y propone una división); la escuela **aprueba o rechaza** y **decide la división**. Puede **cambiarlo de división** después. |
| F10 | Pago al postular | Al postular se **retienen** los créditos de la primera cuota (quedan congelados). Si se **aprueba**, se cobran; si se **rechaza** o el padre **retira** la postulación, se **devuelven al 100%**. Sin saldo suficiente no se puede postular. |
| F11 | Cupo y lista de espera | Si la división está llena, la postulación queda **en lista de espera** (orden de llegada). La escuela **aprueba a mano** al siguiente cuando hay lugar. No se aprueba ni se cambia de división por encima del cupo. |
| F12 | Cuota | **Mes calendario**. Se paga **del 1 al 10**. Desde el 11, sin pagar, queda **vencida**. |
| F13 | Primera cuota | Se cobra **al aprobar**. Si se aprueba a mitad de mes: **mes completo** o **proporcional a los días** que faltan, según lo que elija el admin general para cada escuela. |
| F14 | Cobro | El padre elige **automático** (se descuenta solo, se reintenta cada día del 1 al 10) o **manual** (botón Pagar, con aviso de vencimiento). |
| F15 | Cuota vencida | Aviso en la app y por email. El alumno **sigue** en la escuela, marcado **"No está al día"**. La escuela puede **darlo de baja**. |
| F16 | Comisión | % por escuela, **10% por defecto**, lo edita el admin general. El padre paga **cuota + comisión** (redondeada al peso) y la escuela recibe la cuota entera, como canchas y entrenadores. |
| F17 | Ingreso de la escuela | Se acredita **apenas el padre paga** (no espera a fin de mes). **Sin devolución**: se avisa antes de pagar. |
| F18 | Pago a la escuela | A pedido, como complejos y entrenadores: la escuela solicita, el admin general paga (transferencia o comprobante) o rechaza con motivo. |
| F19 | Baja | La dan la escuela o el padre. **No se devuelve** la cuota pagada; se avisa antes de confirmar. |
| F20 | Cambio de división | El mes pagado no cambia; desde el **mes siguiente** paga la cuota de la nueva división. |
| F21 | Seguimiento | Asistencia por clase (presente / ausente / justificado), **corregible sin límite de días**. Actividad del día y observaciones: **internas**, con opción de **compartir** con el padre. |
| F22 | Clases suspendidas | La escuela puede suspender una fecha (feriado, lluvia). Se avisa por email. |
| F23 | WhatsApp | La escuela carga los links de sus **grupos de WhatsApp**: uno **general** y uno **por división**. Los padres los ven en la app. No hay envío masivo desde la app. |
| F24 | Avisos | **Email** (lista en Requisito 9). **En la app**, para el padre: **cartel** en su sección + **punto azul** en el menú (sin centro de notificaciones). |
| F25 | Estadísticas | Escuela: alumnos activos por división, asistencia, cuotas al día / vencidas, ingresos. Admin general: cantidad de alumnos y listado (escuela, división, activo, cuota al día). |
| F26 | Admin de sede | No ve nada de escuelas. |

| F27 | Retención en espera | Los créditos quedan **retenidos también en lista de espera**. El padre puede **retirar** la postulación cuando quiera y se le devuelve todo. |
| F28 | WhatsApp y deuda | Los links de grupos los ven todos los padres con alumno **activo**, aunque no esté al día. |
| F29 | Cálculo proporcional | Se retiene el **mes completo** (cuota + comisión) de la división propuesta. Al aprobar, la primera cuota es la del **mes de aprobación** con el precio vigente: completo, o `round(cuota × días que faltan, contando el de aprobación / días del mes)` + comisión sobre eso. Lo retenido que sobra **vuelve a la billetera en el mismo momento**. Ej.: cuota 20,000, 10%: se retienen 22,000; aprobado el 20/12 (12 de 31 días) se cobran 7,742 + 774 = 8,516 y vuelven 13,484. |
| F30 | Invitación sin cuenta | El admin carga **DNI + email**; la invitación se manda al email y aparece al registrarse con ese DNI. |
| F31 | DNI del alumno | Un DNI de alumno existe **una sola vez** en la app, cargado por un solo adulto responsable. |

### Pregunta abierta (antes de programar)

- **P7. Aprobar en una división más cara que la propuesta:** propuesta: se cobra la diferencia del saldo del padre; si
  no le alcanza, no se puede aprobar en esa división (sí en una igual o más barata) y se avisa al padre que cargue créditos.

---

## Requisito 1 — Alta y configuración de la escuela (admin general)

1.1 El admin general crea una escuela con: nombre (2 a 80), descripción (hasta 600), logo (opcional, bucket público),
    deporte (Fútbol por defecto), teléfono de contacto, **% de comisión** (1 a 100, 10 por defecto) y **modo de primera
    cuota** (mes completo / proporcional).
1.2 Estados: **Borrador → Publicada → Suspendida** (suspender con motivo 3 a 300). Reactivar vuelve a Borrador.
    Solo una escuela **Publicada** es visible para los clientes y recibe postulaciones.
1.3 Para publicar hace falta al menos **una división con un horario**, lugar, cuota y cupo.
1.4 El admin general suma a los primeros administradores (Requisito 2) y puede editar todo de la escuela.
1.5 El admin general edita la comisión y el modo de primera cuota; los cambios rigen para cuotas **nuevas**.

## Requisito 2 — Miembros: administradores y profesores con usuario

2.1 Un administrador (o el admin general) invita por **DNI** a un administrador o profesor.
2.2 Si el DNI tiene cuenta: se crea una invitación **pendiente**, aviso en la app y email. Si no: invitación por email (P5).
2.3 La persona **acepta o rechaza** la invitación desde "Mi escuela". Recién al aceptar es miembro.
2.4 Un administrador puede quitar miembros y cambiar su tipo. La escuela no puede quedar **sin administradores**.
2.5 Una persona puede ser miembro de varias escuelas, y a la vez cliente y entrenador.

## Requisito 3 — Profesores (lista)

3.1 El administrador carga profesores: nombre y apellido (obligatorios), foto, teléfono, divisiones donde enseña, y
    opcionalmente el **miembro** vinculado (profesor con usuario).
3.2 La lista se muestra en el perfil público (nombre, foto, divisiones). El teléfono no se muestra a los clientes.

## Requisito 4 — Divisiones

4.1 El administrador crea divisiones: nombre (2 a 60, único en la escuela), **edad desde / hasta** (informativa,
    0 a 99, desde ≤ hasta), **lugar** (complejo activo registrado o texto 1 a 200), **cuota mensual** (créditos
    enteros, 1 a 10.000.000), **cupo** (1 a 200) y link del grupo de WhatsApp (opcional).
4.2 **Horarios semanales**: día, inicio y fin en punto o y media; fin después del inicio; no se pisan dentro de la
    misma división. Al menos uno para publicar.
4.3 Bajar el cupo por debajo de los alumnos activos se rechaza (dice cuántos hay).
4.4 Una división con alumnos activos no se borra: se **desactiva** (no recibe postulaciones).
4.5 Cambiar la cuota rige desde el **mes siguiente** (las cuotas ya generadas no cambian).

## Requisito 5 — Alumnos del adulto responsable

5.1 El adulto carga a sus hijos: nombre, apellido, fecha de nacimiento (pasada, hasta 100 años), **DNI** (formato
    `DniInput`), **contacto de emergencia** (nombre + teléfono con `PhoneInput`).
5.2 Solo el adulto que lo cargó ve y edita a su hijo (F6). Los datos los ve también la escuela donde está postulado o
    inscripto; el admin general ve todo. Nadie más.
5.3 La escuela define **preguntas propias** (hasta 10; texto, obligatoria u opcional, hasta 200 la pregunta y 500 la
    respuesta). Se responden al postular y las ve solo la escuela.

## Requisito 6 — Postulación, aprobación y lista de espera

6.1 El padre postula a un hijo a una escuela publicada, proponiendo una división activa, y responde las preguntas.
6.2 Al postular se **retiene** la primera cuota (mes completo de la división propuesta, con comisión según P1). Sin
    saldo suficiente se bloquea con el mensaje de saldo insuficiente (402) y el link a cargar créditos.
6.3 Un alumno no puede tener dos postulaciones o inscripciones vigentes en la **misma escuela**.
6.4 Si la división tiene lugar, queda **Pendiente**; si está llena, **En lista de espera** con su posición.
6.5 El administrador ve postulaciones y lista de espera en orden de llegada. **Aprueba** eligiendo la división (puede
    ser otra; con lugar) o **rechaza** con motivo opcional.
6.6 Al aprobar: se cobra la primera cuota (mes completo o proporcional, F13; si es proporcional o la división es más
    barata, se devuelve la diferencia), la inscripción queda **Activa** y se acredita a la escuela (F17).
6.7 Al rechazar, o si el padre **retira** la postulación: se devuelve el **100%** de lo retenido.
6.8 Todo en una transacción: nunca queda dinero retenido sin postulación ni cobrado sin inscripción.

## Requisito 7 — Cuotas mensuales

7.1 El día **1** de cada mes (hora AR) se genera la cuota de cada inscripción activa: monto de su división, comisión
    vigente de la escuela, vence el **10**.
7.2 **Automático**: se intenta cobrar cada día del 1 al 10; si el saldo no alcanza, se reintenta al día siguiente.
    **Manual**: el padre paga con el botón Pagar (con `expected_total`, como `mark-paid`).
7.3 Desde el **11** sin pagar: **Vencida**. Se puede pagar igual después; al pagar deja de estar vencida.
7.4 "Al día" = no tiene cuotas vencidas.
7.5 Antes de pagar se avisa que **no hay devolución** (F17, F19).
7.6 Generar y cobrar es **idempotente**: una sola cuota por inscripción y mes; un solo cobro por cuota.

## Requisito 8 — Bajas y cambios de división

8.1 La escuela o el padre dan de baja una inscripción. Sin devolución; las cuotas **pendientes** de meses futuros o
    del mes en curso sin pagar se anulan. Las **vencidas** quedan registradas.
8.2 La escuela cambia a un alumno de división si la nueva tiene lugar. Desde el mes siguiente paga la cuota nueva.

## Requisito 9 — Avisos

9.1 **Emails** (best-effort, nunca bloquean):
    - a la escuela: postulación nueva;
    - al padre: postulación aprobada / rechazada, cuota generada (día 1), cuota por vencer (día 8), cuota vencida
      (día 11), observación o actividad compartida nueva, clase suspendida;
    - a la persona invitada: invitación a ser miembro.
9.2 **En la app** (padre): cartel en "Mi escuela de fútbol" (ej. "Cuota de diciembre vencida · Pagar") y **punto azul**
    en el menú mientras haya algo pendiente (cuota por pagar o vencida, novedad compartida sin ver).
9.3 **En la app** (miembro): invitación pendiente visible al entrar.

## Requisito 10 — Clases, asistencia y seguimiento

10.1 Cada fecha de cada horario es una **clase**. Se crea al abrirla (no se generan por adelantado).
10.2 Administradores y profesores con usuario marcan **asistencia** de los alumnos activos de esa división:
     presente / ausente / justificado. Una por alumno y clase; se puede **corregir sin límite**; queda quién y cuándo.
     No se carga asistencia de fechas **futuras**.
10.3 **Actividad del día** (hasta 1000): la carga el administrador o el profesor; interna o **compartida**.
10.4 **Observaciones** de un alumno (hasta 1000): autor, fecha, interna o **compartida**. El autor la puede editar o borrar.
10.5 La escuela puede **suspender** una fecha con motivo (aviso por email a los padres de esa división).
10.6 El padre ve, de su hijo: asistencias, actividades y observaciones **compartidas**.

## Requisito 11 — WhatsApp

11.1 La escuela carga un link de grupo **general** y uno por **división** (`https://chat.whatsapp.com/...`, validado).
11.2 Los padres con alumno activo (P3) ven los links de la escuela y de la división de su hijo.

## Requisito 12 — Pago a la escuela

12.1 Saldo de la escuela = cuotas cobradas (lo que le corresponde, sin comisión) − pagos recibidos.
12.2 Igual que complejos y entrenadores: una solicitud pendiente a la vez, el admin general paga (comprobante en
     `settlement-receipts/schools/<id>/`) o rechaza con motivo, o paga sin solicitud.
12.3 Balances: suma "Pagado a escuelas" y "Pendiente de pagar a escuelas"; el Historial global incluye los pagos;
     "recaudado = billeteras + gastado" sigue cuadrando (incluye lo **retenido** por postulaciones).

## Requisito 13 — Estadísticas

13.1 Escuela: alumnos activos (total y por división), postulaciones y lista de espera, % de asistencia por división y
     período, cuotas al día / vencidas, ingresos del período (por día de pago, hora AR).
13.2 Admin general: cantidad de alumnos (activos / bajas) y listado con escuela, división, estado y si está al día.

## Requisito 14 — Vista de cliente

14.1 "Escuela de fútbol" en `lib/navigation.ts` (hoy `available: false`): buscador de escuelas publicadas, perfil
     público (logo, descripción, profes, divisiones con horarios, lugar con modal del complejo, cuota, cupos libres).
14.2 "Mis alumnos": hijos cargados, postulaciones (con posición en lista de espera), inscripciones, cuotas (pagar,
     automático / manual), seguimiento compartido y grupos de WhatsApp.

## Requisito 15 — Seguridad e integridad

15.1 Todo se escribe por funciones de la base (`school_*`, `admin_school_*`); las tablas sin escritura directa.
15.2 RLS: cada uno ve solo lo suyo (padre: sus hijos; miembro: su escuela; admin general: todo; admin de sede: nada).
15.3 Los movimientos de dinero son filas inmutables (billetera, libro de la escuela), como en la migración 043.
15.4 Mensajes de error en español; límites replicados en Zod.
