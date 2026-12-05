# Plan de pruebas — Escuelas de fútbol (Etapas 1 a 5)

Cómo usarlo: seguí las secciones en orden, porque cada una deja datos que usa la siguiente. Marcá cada caso
con `[x]` si dio lo **Esperado**. Si algo falla, anotá el número del caso, qué hiciste y qué viste (una captura
ayuda), y pasámelo.

---

## 0. Preparación

### 0.1 Cuentas
Usá ventanas de incógnito (o navegadores distintos) para tener varias sesiones abiertas a la vez.

| Alias | Rol | Para qué |
|---|---|---|
| **ADMIN** | Admin general | Crea la escuela, fija la comisión, paga a la escuela |
| **ESC-ADM** | Cliente que va a ser administrador de la escuela | Arma la escuela, aprueba, cobra |
| **PROF** | Cliente que va a ser profesor | Toma asistencia |
| **PADRE-1** | Cliente con saldo | Postula a dos hijos |
| **PADRE-2** | Cliente con poco saldo | Casos de saldo insuficiente |
| **SEDE** | Admin de complejo | Verificar que no ve nada de escuelas |

### 0.2 Saldo
- [ ] 0.2.1 Como **ADMIN**, en **Créditos → Clientes**, cargale **200.000** créditos a PADRE-1 y **5.000** a PADRE-2.

### 0.3 Emails
- Mientras el dominio de Resend no esté verificado, solo llegan a la casilla registrada en Resend. Los casos con
  "📧" se dan por buenos si el resto funciona y se verifican cuando esté el dominio.

### 0.4 Tiempos
- Las cuotas mensuales se generan el **día 1** (cron cada hora) y vencen el **10**. Los casos con **⏳** necesitan
  esperar a esas fechas. Si querés acelerarlo, pedime que lo simule con SQL (te pregunto antes de tocar datos).

---

## 1. Alta y armado (Etapa 1)

- [ ] 1.1 **ADMIN** → **Escuelas → Nueva escuela**: nombre, deporte Fútbol, comisión 10%, primera cuota "proporcional".
  - **Esperado:** abre el detalle en **Borrador**.
- [ ] 1.2 En **Miembros**, invitá a ESC-ADM (administrador) y a PROF (profesor) por DNI. 📧
  - **Esperado:** cada uno ve la invitación en **Mis escuelas** y la acepta; aparece **Mi escuela** en su panel.
- [ ] 1.3 **ESC-ADM** carga perfil, una división "Sub 10" (cuota 20.000, cupo 2) con un horario y un profesor.
  - **Esperado:** desaparece la lista de "Para publicarla falta". Publica.
- [ ] 1.4 **PADRE-1** (vista de cliente) → **Escuelas**: ve la escuela publicada y su división con precio final 22.000.
- [ ] 1.5 **SEDE** no ve "Escuelas" en ningún lado del panel ni en estadísticas.

---
## 2. Postulación y primera cuota (Etapa 2)

- [ ] 2.1 **PADRE-1** → **Mis alumnos**: carga dos hijos. Postula al primero a Sub 10.
  - **Esperado:** se retienen 22.000 créditos (se ve en Mi billetera). A ESC-ADM le llega "Postulación nueva". 📧
- [ ] 2.2 **ESC-ADM** → **Postulaciones**: aprueba.
  - **Esperado:** se cobra la cuota proporcional a los días que faltan del mes y vuelve el resto de lo retenido.
    El alumno pasa a **Alumnos**. 📧
- [ ] 2.3 **PADRE-2** intenta postular a un hijo.
  - **Esperado:** no lo deja: el saldo no alcanza para retener la cuota.
- [ ] 2.4 Llená el cupo (2) y postulá otro alumno.
  - **Esperado:** queda **en lista de espera** con los créditos retenidos. Retirar la postulación devuelve el 100%.
- [ ] 2.5 Rechazá una postulación con motivo.
  - **Esperado:** vuelve el 100% de lo retenido y el padre recibe el motivo. 📧

## 3. Cuotas mensuales (Etapa 3) ⏳

- [ ] 3.1 El día 1 se genera la cuota del mes para cada alumno activo. 📧
- [ ] 3.2 Con **cobro automático** activado y saldo, se paga sola entre el 1 y el 10. 📧
- [ ] 3.3 Sin pagar, el día 11 queda **vencida**: el alumno figura "No está al día" y el padre ve el cartel y el punto azul.
- [ ] 3.4 El padre paga una cuota vencida desde **Mis alumnos**.
  - **Esperado:** se descuenta del saldo y el alumno vuelve a estar al día.

## 4. Seguimiento (Etapa 4)

- [ ] 4.1 **PROF** → **Clases**: toma asistencia de una clase de hoy o pasada. Corrige un alumno.
  - **Esperado:** se guarda. Una clase futura no deja tomar asistencia.
- [ ] 4.2 Carga la actividad de la clase y la comparte. 📧
  - **Esperado:** el padre la ve en **Mis alumnos → Ver seguimiento** y se prende el punto azul.
- [ ] 4.3 En **Alumnos → Seguimiento**, escribe una observación interna y otra compartida.
  - **Esperado:** el padre ve solo la compartida.
- [ ] 4.4 **ESC-ADM** suspende una clase futura con motivo. 📧
  - **Esperado:** los padres de la división la ven suspendida. PROF no tiene el botón de suspender.

---
## 5. Dinero de la escuela y estadísticas (Etapa 5)

### 5.1 Billetera de la escuela
- [ ] 5.1.1 **ESC-ADM** → **Mi escuela → Billetera**.
  - **Esperado:** "Disponible para cobrar" = la suma de las cuotas cobradas (sin la comisión). Cada cuota figura en
    Movimientos como "Cuota cobrada" con el alumno.
- [ ] 5.1.2 **PROF** no ve la pestaña **Billetera** ni **Estadísticas**.
- [ ] 5.1.3 **ESC-ADM** → **Solicitar pago → Otro monto**: pedí la mitad.
  - **Esperado:** aparece el cartel de solicitud pendiente y el botón queda deshabilitado (una a la vez).
- [ ] 5.1.4 **ADMIN** recibe el aviso "Solicitud de pago: <escuela>" en Notificaciones; al tocarlo abre
  **Créditos → Solicitudes de pago → Escuelas**.

### 5.2 Pagar y rechazar (ADMIN)
- [ ] 5.2.1 En **Escuelas → Solicitudes pendientes**, **Registrar pago** sin número ni comprobante.
  - **Esperado:** no deja confirmar.
- [ ] 5.2.2 Registrá el pago con número de transferencia y un comprobante (PDF o imagen). 📧
  - **Esperado:** la solicitud desaparece; figura en **Pagos realizados** como "Solicitado". ESC-ADM la ve "Pagada"
    y puede abrir el comprobante desde su Billetera.
- [ ] 5.2.3 En **Saldo por escuela**, **Pagar** el resto (sin solicitud).
  - **Esperado:** el disponible de la escuela queda en 0. No deja pagar más que lo disponible.
- [ ] 5.2.4 Con una cuota nueva cobrada, ESC-ADM pide otro pago y ADMIN lo **rechaza** con motivo. 📧
  - **Esperado:** el monto vuelve al disponible y ESC-ADM ve el motivo en su Billetera.

### 5.3 Balances e historial (ADMIN)
- [ ] 5.3.1 **Balances**: "Pagado a escuelas" = lo pagado en 5.2; "Pendiente de pagar a escuelas" = lo que le queda.
  - **Esperado:** no aparece el cartel rojo de "Los saldos no cuadran".
- [ ] 5.3.2 **Créditos → Historial global**, filtro **Pagos a escuelas**: están los pagos de 5.2 como "Pago a escuela …".

### 5.4 Estadísticas
- [ ] 5.4.1 **ESC-ADM** → **Mi escuela → Estadísticas**: alumnos activos, lista de espera, al día / no al día,
  asistencia (%) e ingresos del período. **Por división** muestra cupo, asistencia e ingresos de cada una.
- [ ] 5.4.2 **ADMIN** → **Estadísticas → Escuelas**: los mismos totales de todas las escuelas, con la comisión y
  la tabla **Por escuela**.
- [ ] 5.4.3 En **Alumnos** (misma pantalla): filtrá Activos / Bajas, "No están al día", por escuela y por DNI.
  - **Esperado:** cada fila muestra escuela, división, estado y si está al día.
- [ ] 5.4.4 **SEDE** → **Estadísticas**: no aparece la pestaña Escuelas.

---

## 6. Antes de lanzar
- [ ] 6.1 Verificar el dominio en Resend y actualizar `RESEND_FROM_EMAIL`; repetir los casos con 📧.
