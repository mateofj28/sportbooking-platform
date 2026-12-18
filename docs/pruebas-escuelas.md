# Guía de pruebas — Escuela de fútbol (Etapas 1 a 5)

Esta guía recorre todo lo que se construyó, en el orden en que lo usaría la gente de verdad. Cada sección deja
datos que usa la siguiente, así que **seguila en orden**.

## Cómo leer cada paso

Cada paso tiene tres partes:

- **Hacé:** lo que tenés que hacer en el sistema, con los nombres exactos de los botones y pestañas.
- **✅ Tiene que pasar:** lo que tenés que ver si funciona bien.
- **❌ No tiene que pasar:** lo que indica un error. Si lo ves, anotalo.

Marcá cada paso con `[x]` cuando dé lo esperado. Si algo falla, anotá el número del paso, qué hiciste y qué viste
(una captura ayuda mucho) y pasámelo.

Los textos entre comillas ("Publicar", "Mis hijos") son los que aparecen en pantalla tal cual.

---

## 0. Preparación (antes de empezar)

### 0.1 Cuentas que vas a usar

Abrí cada cuenta en una ventana de incógnito o en un navegador distinto, así tenés varias sesiones a la vez.
Las cuentas de escuela (ESC-ADM y PROF) tienen que tener el **DNI cargado en su perfil**: la invitación se busca por DNI.

| Alias | Quién es | Para qué la usás |
|---|---|---|
| **ADMIN** | Admin general | Crea la escuela, carga créditos, paga a la escuela |
| **ESC-ADM** | Un cliente común (va a ser administrador de la escuela) | Arma la escuela, aprueba alumnos, cobra |
| **PROF** | Otro cliente común (va a ser profesor) | Toma asistencia y escribe observaciones |
| **PADRE-1** | Cliente con saldo | Inscribe a tres hijos |
| **PADRE-2** | Cliente con poco saldo | Casos de saldo insuficiente y lista de espera |
| **SEDE** | Admin de un complejo | Comprobar que no ve nada de escuelas en el panel |

### 0.2 Datos de ejemplo (usalos tal cual: los números de la guía salen de acá)

| Dato | Valor |
|---|---|
| Escuela | **Escuelita Prueba** · comisión **10%** · primera cuota **"Mes completo"** |
| División 1 | **Sub 10** · cuota **20,000** (el padre paga **22,000**) · cupo **2** |
| División 2 | **Sub 12** · cuota **30,000** (el padre paga **33,000**) · cupo **10** |
| Hijos de PADRE-1 | **Juan**, **Sofía** y **Mateo** (DNI inventados distintos, 8 dígitos) |
| Hijo de PADRE-2 | **Tomás** |
| Link de WhatsApp de prueba | `https://chat.whatsapp.com/AbCdEfGhIj12` (no abre un grupo real; alcanza para probar) |

### 0.3 Saldo inicial
- [ ] **0.3.1 Hacé:** como **ADMIN**, entrá a **Créditos → pestaña "Clientes"**, buscá a PADRE-1, tocá
  **"Ajustar créditos"** → **"Sumar"** → **100,000** → **"Confirmar carga"**. Repetí con PADRE-2 por **5,000**.
  - ✅ Toast "Cargaste 100,000 créditos a …". Cada padre ve su saldo en **Mi billetera** y en la barra de arriba.
  - ❌ El saldo no cambia o queda distinto al cargado.

### 0.4 Anotá los Balances de hoy
- [ ] **0.4.1 Hacé:** como **ADMIN**, entrá a **Balances** y anotá **"Pagado a escuelas"** y
  **"Pendiente de pagar a escuelas"**. Si hay datos de otras pruebas, en la sección 5 vas a comparar contra estos números.

### 0.5 Dónde están los menús
- **Vista de cliente, computadora:** las secciones (grupo **"Escuela de fútbol"**: "Buscar escuelas", "Mis hijos" y "Escuelas donde trabajo") están en el
  **menú del avatar** (arriba a la derecha).
- **Vista de cliente, celular:** en el **menú lateral** (botón de arriba).
- **Panel** (`/dashboard`): menú lateral azul. El admin general ve **"Escuelas"**; quien es de una escuela ve **"Mi escuela"**.
- El cambio entre panel y vista de cliente está en la barra de arriba ("Panel de administración" / "Mi escuela" / "Vista de cliente").

### 0.6 Emails
Mientras el dominio de Resend no esté verificado, los emails **solo llegan a la casilla registrada en Resend**.
Los pasos con 📧 mandan un email: si no te llega, no es un error todavía. Se revisan cuando esté el dominio.

### 0.7 Tiempos
- Las cuotas mensuales se generan solas el **día 1** de cada mes y vencen el **10**. Los pasos con **⏳** necesitan
  esperar a esas fechas. Si querés probarlos antes, pedime que lo simule con SQL (te pregunto antes de tocar datos).
- La asistencia se puede tomar **hoy o en días pasados**, nunca en días futuros. Por eso en el paso 1.8 vas a cargar
  un horario **en el día de la semana de hoy**.

---
## 1. Etapa 1 — Crear y armar la escuela

### Crear la escuela (ADMIN)
- [ ] **1.1 Hacé:** **Panel → "Escuelas" → "Nueva escuela"**. Poné de nombre una sola letra ("E") y tocá **"Crear escuela"**.
  - ✅ Error "El nombre tiene que tener entre 2 y 80 caracteres". No se crea nada.
- [ ] **1.2 Hacé:** cambiá la **"Comisión de SportBooking (%)"** a **0** y tocá **"Crear escuela"**.
  - ✅ Error "La comisión tiene que estar entre 1 y 100".
- [ ] **1.3 Hacé:** completá bien: nombre **Escuelita Prueba**, deporte Fútbol, comisión **10**, primera cuota
  **"Mes completo"**. Tocá **"Crear escuela"**.
  - ✅ Abre el detalle de la escuela con el chip **"Borrador"**, la pestaña **"Administración"** y el cartel
    **"Para publicarla falta:"** con "Cargá al menos una división activa con un horario" y
    "La escuela necesita al menos un administrador". El botón **"Publicar"** está deshabilitado.
  - ✅ En la lista de **Escuelas** aparece con "Sin administrador" en amarillo.
  - ❌ Se puede publicar sin divisiones ni administrador.

### Invitar a los miembros (ADMIN)
- [ ] **1.4 Hacé:** pestaña **"Miembros" → "Invitar"** → "Administrador", un DNI que **no existe** en la app y el email vacío → **"Invitar"**.
  - ✅ Error "Ese DNI no tiene cuenta en la app: cargá también su email para mandarle la invitación".
- [ ] **1.5 Hacé:** invitá a **ESC-ADM** como **"Administrador"** con su DNI. Después invitá a **PROF** como **"Profesor"** con su DNI. 📧
  - ✅ Toast "Invitación enviada: la persona tiene que aceptarla". En **"Invitaciones pendientes"** aparecen los dos
    con "Tiene cuenta: la ve en Escuelas donde trabajo".
  - ✅ Si invitás otra vez el mismo DNI: "Ya hay una invitación pendiente para ese DNI".

### Aceptar la invitación (ESC-ADM y PROF)
- [ ] **1.6 Hacé:** entrá como **ESC-ADM**. En el menú (avatar o menú lateral) buscá **"Escuelas donde trabajo"** → en
  **"Invitaciones"** tocá **"Aceptar"**. Repetí como **PROF**.
  - ✅ Toast `Ya sos parte de Escuelita Prueba. Entrá desde "Mi escuela".`
  - ✅ En el panel (`/dashboard`) aparece **"Mi escuela"** en el menú lateral y abre directo la escuela.
  - ✅ ESC-ADM ve las pestañas **"Billetera"** y **"Estadísticas"**. PROF **no** las ve y arriba dice
    "· Ves la escuela como profesor".
  - ❌ PROF ve "Billetera", "Estadísticas" o "Administración", o puede editar el Perfil.
  - ❌ Antes de aceptar, ESC-ADM ya puede entrar a la escuela.

### Armar la escuela (ESC-ADM)
- [ ] **1.7 Hacé:** pestaña **"Divisiones" → "Nueva división"**. Probá primero errores: nombre de una letra; cupo **0**;
  grupo de WhatsApp `hola`. Tocá **"Guardar"** cada vez.
  - ✅ Errores, en este orden: "El nombre tiene que tener entre 2 y 60 caracteres", "El cupo tiene que ser entre 1 y 200",
    "El grupo de WhatsApp tiene que ser un link de invitación (https://chat.whatsapp.com/...)".
- [ ] **1.8 Hacé:** creá **Sub 10**: "¿Dónde se entrena?" → un complejo registrado (o "Otro lugar" y escribís la
  dirección), cuota **20,000**, cupo **2**, el link de WhatsApp de prueba. Guardá. Tocá **"Horario"** y agregá uno
  en el **día de la semana de hoy** (ej. si hoy es jueves: Jueves 6:00 pm a 7:30 pm).
  Creá **Sub 12** igual, con cuota **30,000**, cupo **10** y un horario también **hoy**.
  - ✅ Toast "División creada: ahora cargale los horarios". La tarjeta muestra el precio **22,000** "por mes · la escuela recibe
    20,000" (33,000 y 30,000 para Sub 12).
  - ✅ Con el horario cargado, desaparece "Cargá al menos una división activa con un horario" del cartel.
  - ✅ Si agregás un horario que termina antes de empezar: "La hora de fin tiene que ser posterior a la de inicio".
  - ❌ El precio que paga el padre no suma el 10%.
- [ ] **1.9 Hacé:** pestaña **"Profesores" → "Nuevo profesor"**: nombre y apellido de PROF, en
  **"Usuario en la app (opcional)"** elegí a PROF y marcá las dos divisiones. Guardá.
  - ✅ Toast "Profesor agregado". La tarjeta dice "Usuario: …". En Divisiones aparece "Profes: …".
- [ ] **1.10 Hacé:** pestaña **"Perfil"**: cargá logo, teléfono, descripción y el **"Grupo general de WhatsApp"** de prueba.
  **"Guardar perfil"**. Pestaña **"Preguntas"** → **"Agregar pregunta"** → "Obra social", marcá **"Obligatoria"** → **"Guardar preguntas"**.
  - ✅ Toasts "Perfil de la escuela guardado" y "Preguntas guardadas".
- [ ] **1.11 Hacé:** mirá el cartel de arriba y tocá **"Publicar"**.
  - ✅ El cartel "Para publicarla falta" desapareció (ya hay administrador y división con horario). Toast
    "Escuela publicada: los clientes ya la ven". El chip pasa a **"Publicada"**.

### Lo que ven los demás
- [ ] **1.12 Hacé:** como **PADRE-1**, en la vista de cliente entrá a **Escuela de fútbol → "Buscar escuelas"**. Buscá "Escuelita".
  Abrí la escuela.
  - ✅ La escuela aparece con "Cuota desde" **22,000** por mes. Adentro: las dos divisiones con horario, lugar,
    "Cupo de 2 alumnos" / "Cupo de 10 alumnos", **"2 lugares libres"** / **"10 lugares libres"**, el profesor y el botón **"Postular"**.
  - ✅ Si el lugar es un complejo registrado, tocándolo se abre la ficha del complejo.
  - ❌ Aparece el teléfono del profesor, o una escuela en Borrador.
- [ ] **1.13 Hacé:** como **SEDE**, recorré el panel.
  - ✅ No hay "Escuelas" ni "Mi escuela" en el menú lateral, y en **Estadísticas** no está la pestaña "Escuelas".

### Suspender y reactivar (ADMIN)
- [ ] **1.14 Hacé:** en la escuela, pestaña **"Administración" → "Suspender escuela"**, motivo "Prueba" → **"Suspender"**.
  - ✅ Toast "Escuela suspendida". ESC-ADM ve el cartel rojo "La administración suspendió esta escuela" con el motivo
    y no tiene el botón "Publicar". PADRE-1 ya no la encuentra en "Buscar escuelas".
- [ ] **1.15 Hacé:** **"Reactivar"**. Después, como **ESC-ADM**, tocá **"Publicar"**.
  - ✅ Toast "Escuela reactivada: queda en borrador" y queda en **"Borrador"** hasta que ESC-ADM la publica de nuevo.
  - ❌ Al reactivar queda publicada sola.

---
## 2. Etapa 2 — Hijos, postulación y primera cuota

### Cargar a los hijos
- [ ] **2.1 Hacé:** como **PADRE-1**, menú → **"Mis hijos" → "Agregar hijo"**. Cargá a **Juan** (nombre, apellido,
  fecha de nacimiento, DNI, contacto de emergencia). Repetí con **Sofía** y **Mateo**.
  - ✅ Toast "Alumno agregado". Cada tarjeta muestra "{edad} años · DNI … · Emergencia: …" y
    "Sin escuelas todavía".
  - ✅ Si dejás el DNI con 3 números: "Revisá el DNI (solo números, entre 6 y 15)".
- [ ] **2.2 Hacé:** como **PADRE-2**, agregá a **Tomás**. Primero probá con el **DNI de Juan**.
  - ✅ Error "Ese DNI ya está cargado en la app por otra persona". Con un DNI propio se guarda.

### Saldo insuficiente (PADRE-2, tiene 5,000)
- [ ] **2.3 Hacé:** como **PADRE-2**, **Escuela de fútbol → "Buscar escuelas" → Escuelita Prueba → "Postular"** en Sub 10.
  - ✅ El resumen dice "Se retienen ahora 22,000" y "Tu saldo 5,000"; aparece el aviso de saldo insuficiente y el
    botón **"Postular"** está deshabilitado.
  - ❌ Deja postular o descuenta algo del saldo.

### Postular y aprobar con mes completo (PADRE-1 y ESC-ADM)
- [ ] **2.4 Hacé:** como **PADRE-1**, postulá a **Juan** a **Sub 10**. Dejá vacía la pregunta "Obra social" y tocá **"Postular"**.
  - ✅ Error "Respondé: Obra social". Completala y postulá.
  - ✅ Toast "¡Postulación enviada! La escuela la va a revisar." y te lleva a **Mis hijos**: chip
    **"Esperando aprobación"** y "Tenés 22,000 retenidos hasta que la escuela decida". Saldo: **78,000**. 📧 (a ESC-ADM)
  - ✅ Si abrís "Postular" otra vez, Juan ya no aparece en la lista **"Hijo"**.
- [ ] **2.4.1 Hacé:** volvé a **"Buscar escuelas"**. Después abrí Escuelita Prueba.
  - ✅ Al costado de la lista (en celular, arriba) aparece **una sola vez** el cuadro **"Tus hijos sin escuela"** con
    Sofía y Mateo (Juan ya no, porque está postulado). Las tarjetas de las escuelas no muestran ningún aviso.
  - ✅ En la escuela, el cuadro **"Inscripción"** muestra "Tus hijos sin postular a esta escuela" con Sofía y Mateo,
    cada uno con su botón **"Postular"**. Al tocar el de Sofía, el formulario abre con **Sofía ya elegida**.
  - ✅ Cuando todos tus hijos están en alguna escuela, el cuadro del costado desaparece y la lista ocupa todo el ancho.
  - ✅ Un hijo **rechazado**, **retirado** o **dado de baja** vuelve a aparecer como "sin postular" (puede postular de nuevo).
- [ ] **2.5 Hacé:** como **ESC-ADM**, pestaña **"Postulaciones"**.
  - ✅ La tarjeta de Juan muestra edad, "Pide Sub 10 · … · retenido 22,000", DNI, emergencia, responsable, contacto y
    la respuesta de "Obra social".
  - ✅ **PROF** ve la misma tarjeta pero **sin** los botones "Aprobar" / "Rechazar".
- [ ] **2.6 Hacé:** como **ESC-ADM**, **"Aprobar"** → División **Sub 10** → **"Aprobar"**. 📧
  - ✅ Toast "Inscripción aprobada: se cobró 22,000 créditos" (mes completo: no vuelve nada).
  - ✅ PADRE-1 ve a Juan **"Inscripto"**, la fila "Cuota {mes actual}" con chip **"Pagada"**, los botones
    **"Grupo de Sub 10"** y **"Grupo general"**, el interruptor **"Cobro automático de la cuota"**,
    **"Ver seguimiento (asistencia y observaciones)"** y **"Dar de baja"**. Saldo sigue en **78,000**.
  - ❌ Se le cobra otra vez, o el saldo baja de 78,000.
- [ ] **2.7 Hacé:** postulá a **Sofía** a Sub 10 y aprobala igual.
  - ✅ Saldo de PADRE-1: **56,000**. En la ficha pública, Sub 10 ahora dice **"Llena · lista de espera"**.

### Lista de espera y división más cara (PADRE-2 y ESC-ADM)
- [ ] **2.8 Hacé:** como **ADMIN**, cargale **20,000** más a PADRE-2 (queda en 25,000). Como **PADRE-2**, postulá a
  **Tomás** a **Sub 10** (que está llena).
  - ✅ En la lista "División" Sub 10 dice "lista de espera". Toast "Quedó en lista de espera. La escuela te avisa
    cuando haya lugar." En Mis hijos: chip **"En lista de espera · puesto 1"** y 22,000 retenidos. Saldo: **3,000**.
- [ ] **2.9 Hacé:** como **ESC-ADM**, en **Postulaciones** aprobá a Tomás en **Sub 10**.
  - ✅ Error "La división Sub 10 está llena (cupo de 2). Elegí otra o liberá un lugar." No se aprueba.
- [ ] **2.10 Hacé:** ahora elegí **Sub 12** y **"Aprobar"**.
  - ✅ El texto avisa "Esa división es más cara: la diferencia sale del saldo del padre". Al aprobar, el modal sigue
    abierto con "Al padre le faltan 8,000 créditos para esa división. Le avisamos por email que cargue créditos." 📧
    (Sub 12 cuesta 33,000, hay 22,000 retenidos y PADRE-2 tiene 3,000: faltan 8,000).
  - ❌ Lo aprueba igual, o el saldo de PADRE-2 queda negativo.
- [ ] **2.11 Hacé:** como **ADMIN**, cargale **10,000** a PADRE-2 (queda en 13,000). Como **ESC-ADM**, aprobá a Tomás en **Sub 12**.
  - ✅ Toast "Inscripción aprobada: se cobró 33,000 créditos". PADRE-2 queda con **2,000** y Tomás "Inscripto" en Sub 12.

### Retirar y rechazar (PADRE-1 y ESC-ADM)
- [ ] **2.12 Hacé:** como **PADRE-1**, postulá a **Mateo** a **Sub 12** (saldo baja a 23,000). En Mis hijos tocá
  **"Retirar postulación" → "Confirmar"**.
  - ✅ Toast "Postulación retirada: te devolvimos 33,000 créditos". Chip **"Retirada"**. Saldo vuelve a **56,000**.
- [ ] **2.13 Hacé:** postulá a Mateo otra vez. Como **ESC-ADM**, **"Rechazar"** con motivo "Prueba de rechazo". 📧
  - ✅ Toast "Postulación rechazada: le devolvimos lo retenido". PADRE-1 ve **"No aprobada"** y
    "No lo aprobaron: Prueba de rechazo. Te devolvimos lo retenido." Saldo **56,000**.

### Primera cuota proporcional (ADMIN, PADRE-1 y ESC-ADM)
- [ ] **2.14 Hacé:** como **ADMIN**, pestaña **"Administración" → "Primera cuota"** → **"Proporcional a los días que faltan"** → **"Guardar"**.
  - ✅ Toast "Comisión y primera cuota guardadas".
- [ ] **2.15 Hacé:** como **PADRE-1**, postulá a **Mateo** a **Sub 12** por tercera vez (se retienen 33,000).
  Como **ESC-ADM**, aprobalo en Sub 12.
  - ✅ El modal dice "…con lo retenido (33,000 créditos), proporcional a los días que quedan".
  - ✅ Se cobra solo la parte del mes que falta y el resto vuelve en el momento. Cuenta para verificar:
    - días que faltan = días del mes − día de hoy + 1 (hoy cuenta);
    - cuota = redondeo(30,000 × días que faltan ÷ días del mes);
    - comisión = redondeo(cuota × 10%); se cobra cuota + comisión;
    - **ejemplo** aprobando el **15 de diciembre** (31 días, faltan 17): cuota 16,452 + comisión 1,645 =
      **se cobró 18,097**, vuelven **14,903** y el saldo de PADRE-1 queda en **37,903**.
  - ✅ En **Mi billetera** de PADRE-1 se ven la retención y la devolución de la diferencia.
  - ❌ Se cobra el mes completo (33,000), o no vuelve la diferencia.

### Cambiar de división (ESC-ADM)
- [ ] **2.16 Hacé:** pestaña **"Alumnos"** → fila de **Sofía** → **"Cambiar división"** → **Sub 12** → **"Cambiar"**.
  - ✅ Aviso "El mes ya pagado no cambia. Desde el mes que viene paga la cuota de la división nueva." y toast
    "Alumno cambiado de división: la cuota nueva rige desde el mes que viene". Sub 10 vuelve a tener 1 lugar libre.
  - ✅ La lista de **Alumnos** muestra a Juan (Sub 10), Sofía, Tomás y Mateo (Sub 12), todos con **"Al día"**.

---
## 3. Etapa 3 — Cuotas mensuales

> Hacé ahora el paso 3.1 y seguí con las secciones 4 y 5. Los pasos 3.2 a 3.6 se hacen cuando llegue el día 1 del
> mes siguiente (o cuando te lo simule). La baja de un alumno (sección 6) dejala para el final.

### Cobro automático (se puede probar ya)
- [ ] **3.1 Hacé:** como **PADRE-1**, en **Mis hijos**, prendé **"Cobro automático de la cuota"** en **Juan**. Dejalo
  apagado en Sofía y Mateo.
  - ✅ Toast "Cobro automático activado" y el texto cambia a "La descontamos de tu saldo del 1 al 10 de cada mes.
    Si no alcanza, te avisamos." Al apagarlo: "Cobro automático desactivado: pagás cada cuota con el botón Pagar".

### El mes siguiente ⏳ (o pedime que lo simule)
- [ ] **3.2 El día 1:** se genera la cuota del mes para cada alumno **"Inscripto"**. 📧
  - ✅ **Juan** (cobro automático, hay saldo): su cuota del mes aparece **"Pagada"** sola. 📧
  - ✅ **Sofía**: su cuota es la de **Sub 12** (**33,000**), porque cambió de división el mes anterior.
  - ✅ **Sofía y Mateo**: chip **"Por pagar"** con "vence 10 …" y botón **"Pagar"**. Arriba, el cartel amarillo
    "Tenés 2 cuotas por pagar (se pagan del 1 al 10). Total: …". **Punto azul** en "Mis hijos" del menú.
  - ✅ **Tomás** (PADRE-2 tiene 2,000): "Por pagar" y el cartel agrega "(cargá créditos: tu saldo no alcanza)".
  - ❌ Se genera dos veces la cuota del mismo mes, o se cobra una cuota sin cobro automático.
- [ ] **3.3 Pagar a mano:** como **PADRE-1**, **"Pagar"** en la cuota de Mateo → **"Pagar"**.
  - ✅ El aviso dice "Pagás la cuota de {mes} de Mateo con … de tu saldo (tenés …). La cuota no tiene devolución."
    Toast "Cuota pagada: …". El chip pasa a "Pagada" y el cartel baja a 1 cuota.
  - ✅ En la **Billetera** de la escuela (ESC-ADM) aparece la cuota cobrada en el momento.
- [ ] **3.4 Dos días antes de vencer (día 8):** recordatorio por email a quien no pagó (una sola vez). 📧
- [ ] **3.5 El día 11:** la cuota de Sofía queda **"Vencida"**. 📧
  - ✅ PADRE-1 ve el cartel rojo "Tenés 1 cuota vencida. Tu hijo figura como "No está al día"."
  - ✅ ESC-ADM, en **Alumnos**, ve a Sofía con **"No está al día (1)"**. Sofía sigue inscripta y ve los grupos de WhatsApp.
- [ ] **3.6 Pagar una vencida:** PADRE-1 paga la cuota vencida de Sofía.
  - ✅ Se paga igual. Sofía vuelve a **"Al día"** y el cartel desaparece.

---
## 4. Etapa 4 — Clases, asistencia y seguimiento

### Tomar asistencia (PROF)
- [ ] **4.1 Hacé:** como **PROF**, **Mi escuela → "Clases"**. Mirá la semana actual.
  - ✅ Están las clases de Sub 10 y Sub 12 de **hoy** (el día dice "· hoy") con el chip **"Sin asistencia"** o **"Próxima"**.
  - ✅ Con **"Semana siguiente"** ves las de la otra semana con **"Próxima"**; aparece **"Esta semana"** para volver.
- [ ] **4.2 Hacé:** abrí una clase de la **semana siguiente**.
  - ✅ Dice "La asistencia se toma el día de la clase o después." y no deja marcar.
  - ✅ PROF **no** ve la sección "Suspender la clase".
- [ ] **4.3 Hacé:** abrí la clase de **hoy de Sub 12** → **"Todos presentes"** → **"Guardar asistencia"**.
  - ✅ Toast "Asistencia guardada". En el calendario la clase dice **"3/3 presentes"**.
- [ ] **4.4 Hacé (corregir):** abrila otra vez, marcá a **Tomás** con **"A"** (Ausente) → **"Guardar asistencia"**.
  - ✅ El calendario pasa a **"2/3 presentes"**. Se puede corregir todas las veces que haga falta.
- [ ] **4.5 Hacé:** en la clase de **hoy de Sub 10**, marcá a **Juan** "P" y guardá.
  - ✅ "1/1 presentes".

### Actividad del día (PROF)
- [ ] **4.6 Hacé:** en la clase de hoy de Sub 12, en **"Actividad del día"** escribí "Pases cortos y control orientado",
  prendé **"Compartir con los padres"** → **"Guardar actividad"**. 📧 (a PADRE-1 y PADRE-2)
  - ✅ Toast "Actividad guardada y compartida con los padres", chip "Compartida con los padres". En el calendario: "Actividad compartida".
- [ ] **4.7 Hacé:** en la clase de hoy de Sub 10, escribí una actividad **sin** compartir y guardá.
  - ✅ Toast "Actividad guardada". PADRE-1 **no** la ve en el seguimiento de Juan.

### Observaciones (PROF y ESC-ADM)
- [ ] **4.8 Hacé:** como **PROF**, **"Alumnos"** → fila de **Sofía** → **"Seguimiento"**.
  - ✅ En "Asistencia": "100% de asistencia · 1 presentes, 0 ausentes, 0 justificadas" y el chip del día.
- [ ] **4.9 Hacé:** escribí "Le cuesta la pierna izquierda" **sin** compartir → **"Agregar"**. Después escribí
  "Mejoró mucho el control de pelota", prendé **"Compartir con el responsable"** → **"Agregar"**. 📧 (a PADRE-1)
  - ✅ Toasts "Observación guardada" y "Observación guardada y compartida con el responsable". Chips **"Interna"** y **"Compartida"**.
- [ ] **4.10 Hacé:** como **ESC-ADM**, abrí el seguimiento de Sofía, editá la observación interna y borrala.
  - ✅ Un administrador puede editar y borrar las de cualquiera. Toast "Observación borrada".
  - ✅ PROF solo ve los botones de editar y borrar en **sus** observaciones.

### Suspender una clase (ESC-ADM)
- [ ] **4.11 Hacé:** abrí la clase de **hoy de Sub 12** (ya tiene asistencia).
  - ✅ Dice "Ya tiene asistencia tomada: no se puede suspender." y no hay botón para suspender.
- [ ] **4.12 Hacé:** **"Semana siguiente"** → clase de Sub 12 → **"Suspender (feriado, lluvia…)"**. Probá con el motivo
  "ab" y después con "Feriado" → **"Suspender y avisar"**. 📧 (a PADRE-1 y PADRE-2)
  - ✅ Con "ab": "Escribí el motivo (entre 3 y 300 caracteres)". Con "Feriado": toast
    "Clase suspendida: les avisamos a los padres" y chip **"Suspendida"** en el calendario.
- [ ] **4.13 Hacé:** reactivala y suspendela de nuevo (para que la vea el padre).
  - ✅ Toast "Clase reactivada"; al volver a suspender, otra vez "Suspendida".

### Lo que ve el padre (PADRE-1)
- [ ] **4.14 Hacé:** como **PADRE-1**, mirá el menú.
  - ✅ **Punto azul** en "Mis hijos" (y en el botón del menú en celular).
- [ ] **4.14b Hacé:** en **Mis hijos**, mirá el botón **"Ver seguimiento"** de Sofía.
  - ✅ Tiene un **punto azul** y dice "Hay novedades sin ver". Al abrirlo el punto desaparece (el de otro hijo, si tiene novedades, sigue). Una observación compartida nueva o editada lo vuelve a prender.
- [ ] **4.15 Hacé:** **Mis hijos** → Sofía → **"Ver seguimiento (asistencia y observaciones)"**.
  - ✅ "Clases suspendidas": la de la semana siguiente con "Feriado".
  - ✅ "Asistencia": 100%, con el chip del día "Presente".
  - ✅ "Observaciones de la escuela": **solo** "Mejoró mucho el control de pelota".
  - ✅ "Actividades": "Pases cortos y control orientado".
  - ✅ Al cerrar, el punto azul se apaga (si no hay cuotas por pagar).
  - ❌ Aparece la observación interna o la actividad de Sub 10 que no se compartió.
- [ ] **4.16 Hacé:** el seguimiento de **Juan**.
  - ✅ Asistencia 100%, "Sin observaciones compartidas." y "Sin actividades compartidas.".
- [ ] **4.17 Hacé:** como **PADRE-2**, el seguimiento de **Tomás**.
  - ✅ Asistencia **0%** (1 ausente), la actividad compartida de Sub 12 y la clase suspendida.

---
## 5. Etapa 5 — Dinero de la escuela y estadísticas

En esta sección, **"cuota de Mateo"** es lo que se le acreditó a la escuela en el paso 2.15 (la cuota proporcional
**sin** comisión; en el ejemplo del 15 de diciembre, 16,452). Si en la sección 3 ya se pagaron cuotas nuevas, sumalas.

### Billetera de la escuela (ESC-ADM)
- [ ] **5.1 Hacé:** **Mi escuela → "Billetera"**.
  - ✅ **"Disponible para cobrar"** = 20,000 (Juan) + 20,000 (Sofía) + 30,000 (Tomás) + cuota de Mateo
    (ejemplo: **86,452**). "Solicitado (pendiente)" en 0.
  - ✅ En **"Movimientos"**, una fila **"Cuota cobrada"** por alumno con el mes y el nombre. ESC-ADM **no** ve la comisión.
  - ❌ El disponible incluye la comisión (ej. 95,097) o falta alguna cuota.

### Solicitar y rechazar (ESC-ADM y ADMIN)
- [ ] **5.2 Hacé:** **"Solicitar pago" → "Otro monto"** → escribí un número **mayor** al disponible.
  - ✅ Error "Pueden pedir entre 1 y …" y el botón no se habilita.
- [ ] **5.3 Hacé:** pedí **30,000** → **"Solicitar 30,000 créditos"**.
  - ✅ Toast "Se pidió el pago de 30,000 créditos. Les avisamos por email cuando se resuelva." Cartel amarillo
    "Se pidió el pago de 30,000 … Está pendiente". **"Solicitar pago"** queda deshabilitado (una solicitud a la vez).
    En "Solicitudes de pago" figura **"Pendiente"**.
- [ ] **5.4 Hacé:** como **ADMIN**, abrí la **campana / Notificaciones**.
  - ✅ Aviso **"Solicitud de pago: Escuelita Prueba"** (tipo "Solicitud de pago (escuela)"). Al tocarlo abre
    **Créditos → "Solicitudes de pago" → "Escuelas"**, que también tiene el contador amarillo en la pestaña.
- [ ] **5.5 Hacé:** en **"Solicitudes pendientes"** está Escuelita Prueba con "Pidió {nombre de ESC-ADM}" y 30,000.
  **"Rechazar"** → motivo "ab" y después "Faltan los datos bancarios" → **"Rechazar solicitud"**. 📧 (a ESC-ADM)
  - ✅ Con "ab" el botón no se habilita. Después: toast "Solicitud de Escuelita Prueba rechazada".
  - ✅ ESC-ADM ve la solicitud **"Rechazada"** con "Motivo: Faltan los datos bancarios", el disponible vuelve al total
    y puede pedir otra.

### Pagar (ESC-ADM y ADMIN)
- [ ] **5.6 Hacé:** como **ESC-ADM**, pedí otra vez **30,000**. Como **ADMIN**, **"Registrar pago"** sin cargar número
  ni comprobante.
  - ✅ El modal dice "El monto es el que pidió la escuela y no se puede cambiar." y el botón
    **"Registrar pago de 30,000 créditos"** está deshabilitado.
- [ ] **5.7 Hacé:** cargá el número **TRF-ESC-001** y adjuntá un comprobante (imagen o PDF de menos de 5 MB) →
  **"Registrar pago de 30,000 créditos"**. 📧 (a ESC-ADM)
  - ✅ Toast "Pago registrado: 30,000 créditos a Escuelita Prueba". La solicitud desaparece de pendientes.
  - ✅ En **"Pagos realizados"**: 30,000, origen "Solicitado · TRF-ESC-001" y **"Ver comprobante"** abre el archivo.
  - ✅ ESC-ADM ve la solicitud **"Pagada"**, el movimiento "Pago de la empresa (solicitado)" con −30,000 y puede
    abrir el comprobante. Su disponible bajó 30,000.
  - ✅ Si adjuntás un archivo de más de 5 MB: "El comprobante pesa más de 5 MB."
- [ ] **5.8 Hacé:** en **"Saldo por escuela"**, fila de Escuelita Prueba → **"Pagar"** → **"Otro monto"** → un número
  mayor al disponible.
  - ✅ "Podés pagar entre 1 y …" y no deja confirmar.
- [ ] **5.9 Hacé:** elegí **"Todo lo disponible"**, número **TRF-ESC-002** → **"Registrar pago de …"**. 📧
  - ✅ En "Saldo por escuela" el disponible queda en **0** y el botón "Pagar" se deshabilita. En "Pagos realizados"
    figura con origen **"Por la empresa"**.
  - ✅ ESC-ADM ve el disponible en 0 y "Solicitar pago" deshabilitado.
  - ❌ Se puede pagar dos veces lo mismo o el disponible queda negativo.

### Balances e historial (ADMIN)
- [ ] **5.10 Hacé:** **Balances**.
  - ✅ **"Pagado a escuelas"** subió exactamente lo que pagaste en 5.7 y 5.9 (comparalo con lo que anotaste en 0.4).
  - ✅ **"Pendiente de pagar a escuelas"** volvió al valor de 0.4 (todo lo de Escuelita Prueba está pagado) y dice
    "0 créditos ya solicitados".
  - ✅ **No** aparece el cartel rojo "Los saldos no cuadran".
- [ ] **5.11 Hacé:** **Créditos → "Historial global"** → tipo **"Pagos a escuelas"**.
  - ✅ Están los dos pagos como "Pago a escuela Escuelita Prueba", con los montos de 5.7 y 5.9.

### Estadísticas de la escuela (ESC-ADM)
- [ ] **5.12 Hacé:** **Mi escuela → "Estadísticas"**, período **"Últimos 30 días"**.
  - ✅ **"Alumnos activos": 4**, con "0 en lista de espera · 0 postulaciones" (Tomás ya salió de la lista de espera).
  - ✅ **"Al día": 4** ("0 no están al día"). **"Altas": 4**. **"Bajas": 0**.
  - ✅ **"Asistencia": 75%** ("2 clases con asistencia": 3 presentes de 4 marcados).
  - ✅ **"Ingresos"** = lo mismo que el disponible de 5.1 (ej. 86,452). No hay tarjeta de comisión.
  - ✅ **"Por división"**: Sub 10 con **1 / 2** alumnos y **100%**; Sub 12 con **3 / 10** y **66.7%**.
  - ✅ **"Ingresos por día"**: los días en que se aprobaron las inscripciones.
- [ ] **5.13 Hacé:** cambiá a **"Hoy"** y después a **"Personalizado"** sin elegir fechas.
  - ✅ "Hoy" muestra solo lo de hoy. "Personalizado" pide "Elegí las fechas del período." hasta que elegís el rango.
- [ ] **5.14 Hacé:** como **PROF**, buscá la pestaña "Estadísticas".
  - ✅ No está.

### Estadísticas y alumnos de todas las escuelas (ADMIN)
- [ ] **5.15 Hacé:** **Estadísticas → pestaña "Escuelas"**.
  - ✅ Las mismas tarjetas sumando todas las escuelas, más **"Comisión de cuotas"** (ej. 2,000 + 2,000 + 3,000 +
    1,645 = **8,645**, con "Cobrado a padres: …") y **"Escuelas"**.
  - ✅ La tabla **"Por escuela"** con Escuelita Prueba: 4 alumnos, ingresos y comisión.
- [ ] **5.16 Hacé:** abajo, en **"Alumnos"**: pestañas **"Activos (4)"**, **"Bajas (0)"**, "Todos". Filtrá
  **"Cuotas" → "No están al día"**, después **"Escuela"** → Escuelita Prueba, y buscá el **DNI de Tomás**.
  - ✅ Cada fila muestra alumno con DNI y edad, escuela, división, **"Activo"**, **"Al día"**, adulto responsable y fecha.
  - ✅ "No están al día" no muestra a nadie (salvo que ya hayas hecho el paso 3.5). Por DNI aparece solo Tomás.
- [ ] **5.17 Hacé:** como **SEDE**, **Estadísticas**.
  - ✅ No aparece la pestaña "Escuelas".

---
## 6. Al final — Dar de baja

Hacelo cuando ya probaste todo lo anterior (incluida la sección 3, si querés ver las cuotas de los cuatro).

- [ ] **6.1 Hacé:** como **PADRE-1**, **Mis hijos** → Mateo → **"Dar de baja" → "Confirmar"**.
  - ✅ El aviso dice "Mateo deja de estar inscripto. La cuota ya pagada no se devuelve." Toast "Baja confirmada".
  - ✅ Mateo queda **"Dado de baja"**, sigue teniendo **"Ver seguimiento"** y ya no ve los grupos de WhatsApp ni el cobro automático.
  - ✅ Su saldo **no** cambia (no hay devolución). Si tenía una cuota "Por pagar", deja de figurar.
- [ ] **6.2 Hacé:** como **ESC-ADM**, **"Alumnos" → "Dados de baja"**.
  - ✅ Está Mateo. En Activos ya no. En la ficha pública, Sub 12 tiene un lugar libre más.
- [ ] **6.3 Hacé:** **"Estadísticas"** (ESC-ADM) y **Estadísticas → Escuelas → "Alumnos"** (ADMIN).
  - ✅ "Alumnos activos": **3**, "Bajas": **1**. En la lista, pestaña **"Bajas (1)"** con Mateo como **"Baja"** y la fecha.
  - ✅ Los ingresos **no** bajan: la cuota de Mateo ya se cobró.

---

## 7. Resumen: quién ve qué

Usalo para un repaso rápido al final. "—" = no lo ve.

| Pantalla | ADMIN | ESC-ADM | PROF | PADRE | SEDE |
|---|---|---|---|---|---|
| Panel → "Escuelas" (lista y alta) | ✅ | — | — | — | — |
| Panel → "Mi escuela" | ✅ (desde Escuelas) | ✅ | ✅ | — | — |
| Clases: tomar asistencia y actividad | ✅ | ✅ | ✅ | — | — |
| Clases: suspender | ✅ | ✅ | — | — | — |
| Postulaciones: aprobar / rechazar | ✅ | ✅ | ve, sin botones | — | — |
| Alumnos → Seguimiento | ✅ | ✅ | ✅ | — | — |
| Alumnos → cambiar división / dar de baja | ✅ | ✅ | — | — | — |
| Divisiones, Profesores, Miembros, Perfil, Preguntas: editar | ✅ | ✅ | solo ver | — | — |
| Billetera de la escuela / Solicitar pago | ve (sin solicitar) | ✅ | — | — | — |
| Estadísticas de la escuela | ✅ | ✅ | — | — | — |
| Administración (comisión, primera cuota, suspender) | ✅ | — | — | — | — |
| Créditos → Solicitudes de pago → Escuelas | ✅ | — | — | — | — |
| Estadísticas → Escuelas (todas + alumnos) | ✅ | — | — | — | — |
| "Buscar escuelas" y "Mis hijos" (vista de cliente) | ✅ | ✅ | ✅ | ✅ | ✅ |

---

## 8. Qué pasarme si algo falla

- El **número del paso** (ej. "2.10").
- **Con qué cuenta** estabas (ADMIN, ESC-ADM, PROF, PADRE-1, PADRE-2, SEDE).
- **Qué hiciste** y **qué viste** (texto del error o una captura).
- Si fue en **celular o computadora**.
