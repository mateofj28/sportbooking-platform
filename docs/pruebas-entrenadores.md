# Plan de pruebas — Entrenadores (Etapas 1 a 4)

Cómo usarlo: seguí las secciones en orden, porque cada una deja datos que usa la siguiente. Marcá cada caso
con `[x]` si dio lo **Esperado**. Si algo falla, anotá el número del caso, qué hiciste y qué viste (una captura
ayuda), y pasámelo.

---

## 0. Preparación

### 0.1 Cuentas
Usá una ventana normal y ventanas de incógnito (o navegadores distintos) para tener varias sesiones abiertas a la vez.

| Alias | Rol | Para qué |
|---|---|---|
| **ADMIN** | Admin general (Mateo) | Configura, da de alta, cobra comisión, paga |
| **SEDE** | Admin de complejo (Juan) | Verificar que no ve nada de entrenadores |
| **ENT-A** | Entrenador nuevo (lo creás en la sección 2) | Da clases, cobra |
| **ENT-B** | Entrenador nuevo (sección 2) | Suspensión y casos de otro entrenador |
| **CLI-1** | Cliente (Matias) | Reserva clases |
| **CLI-2** | Cliente nuevo (registrate con otro email) | Clases grupales, concurrencia |

### 0.2 Saldo
- [ ] 0.2.1 Como **ADMIN**, en **Créditos → Clientes**, cargale **100.000** créditos a CLI-1 y **15.000** a CLI-2.
  - **Esperado:** el saldo se ve en la Billetera de cada cliente.

### 0.3 Emails
- Mientras el dominio de Resend no esté verificado, solo llegan emails a la casilla registrada en Resend.
  Los casos con "📧" se pueden dar por buenos si el resto funciona, y se verifican cuando esté el dominio.

### 0.4 Tiempos (importante)
- Las clases se reservan con **24 h o más** de anticipación y hasta **30 días**.
- Algunos casos necesitan **esperar** a que pase el tiempo real:
  - el recordatorio (2 h antes),
  - la cancelación automática de impagas (menos de 24 h),
  - la clase terminada (para que el entrenador cobre).
- Están marcados con **⏳**. Conviene reservar esas clases el día 1 y volver a revisarlas los días siguientes.
  Si querés acelerarlo, pedime que mueva una clase de prueba en el tiempo con SQL (te pregunto antes de tocar datos).

---

## 1. Deportes (ADMIN)

`/dashboard/sports`

- [ ] 1.1 Editá **Pádel** y **Tenis**: activá "Admite clases con entrenadores".
  - **Esperado:** en la tabla, la columna CLASES dice "Sí". El modal aclara que la duración y el cupo los elige cada entrenador.
- [ ] 1.2 Dejá **Fútbol** sin clases (CLASES: "No").

---

## 2. Alta de entrenadores (ADMIN)

`/dashboard/trainers`

- [ ] 2.1 **Nuevo entrenador** sin teléfono o sin DNI.
  - **Esperado:** el botón "Crear entrenador" queda deshabilitado.
- [ ] 2.2 Usá un DNI que ya existe.
  - **Esperado:** error de DNI duplicado.
- [ ] 2.3 Usá un email que ya existe.
  - **Esperado:** error "Ya existe una cuenta con ese email".
- [ ] 2.4 Contraseña débil (ej. `abc`).
  - **Esperado:** error de contraseña.
- [ ] 2.5 Creá **ENT-A** con todos los datos.
  - **Esperado:** te lleva a su detalle, con estado **Borrador** y "Le falta para publicar".
- [ ] 2.6 Creá **ENT-B** desde **Usuarios → Nuevo Usuario** con rol **Entrenador**.
  - **Esperado:** aparece en Entrenadores como Borrador y en Usuarios con rol "Entrenador".
- [ ] 2.7 **Hacer entrenador a un cliente:** en Usuarios, editá CLI-2 y ponele rol Entrenador. Guardá y después volvé a ponerle Cliente.
  - **Esperado:** con rol Entrenador aparece en Entrenadores (Borrador); al volver a Cliente, la lista lo marca "Ya no tiene rol de entrenador". **Su saldo no cambia.**
- [ ] 2.8 Filtros de la lista: pestañas Todos / Publicados / Borradores / Suspendidos y búsqueda por nombre, email o DNI.
  - **Esperado:** los contadores de cada pestaña cuadran.
- [ ] 2.9 No hay registro público de entrenadores: en `/register` no existe la opción.

---

## 3. Panel del entrenador (ENT-A)

Iniciá sesión como **ENT-A**.

### 3.1 Acceso y menú
- [ ] 3.1.1 Al entrar va a `/dashboard`, con el título "Hola, …", el estado **Borrador** y la lista de lo que falta.
- [ ] 3.1.2 El menú lateral muestra solo: Dashboard, Mis clases, Disponibilidad, Bloqueos, Mi perfil de entrenador, Billetera, Estadísticas, Notificaciones y Ayuda.
- [ ] 3.1.3 Escribí a mano `/dashboard/bookings`, `/dashboard/venues`, `/dashboard/points` y `/dashboard/trainers`.
  - **Esperado:** no entra (lo devuelve al panel).
- [ ] 3.1.4 El botón "Publicar perfil" está deshabilitado mientras falten cosas.

### 3.2 Perfil
`/dashboard/trainer/profile`
- [ ] 3.2.1 Solo aparecen Pádel y Tenis (los que admiten clases), como una lista simple. La duración y el cupo no están acá.
- [ ] 3.2.2 Escribí más de 300 caracteres en la descripción.
  - **Esperado:** no deja pasar de 300 y el contador lo muestra.
- [ ] 3.2.3 Guardá sin deportes.
  - **Esperado:** error "Elegí al menos un deporte".
- [ ] 3.2.4 Guardá con Pádel y Tenis, descripción y experiencia.
  - **Esperado:** "Perfil guardado".
- [ ] 3.2.5 Nombre, teléfono y DNI se ven en solo lectura, con el link a "Mi perfil".

### 3.3 Franjas
`/dashboard/trainer/availability`. Para elegir los días, mirá qué día de la semana es **pasado mañana** y usá ese día, así podés reservar enseguida.
- [ ] 3.3.1 Las horas de la franja se eligen en punto o y media (:00 / :30) y no hay campos de fecha u hora del navegador.
- [ ] 3.3.2 En "Nueva franja" fijate en "¿Cuánto dura la clase?" y "Alumnos por clase". Con alumnos **1**, no pide tarifa grupal. Poné alumnos **4** y dejá la tarifa grupal vacía.
  - **Esperado:** con 4 alumnos pide la tarifa grupal y no deja guardar sin ella.
- [ ] 3.3.2b En una franja de 2 h, las opciones de duración son 30 min, 1 h, 1 h y media y 2 h (no hay 2 h y media).
- [ ] 3.3.2c Una franja de 18:30 a 20:00 se puede guardar y muestra "6:30 pm a 8:00 pm". Con duración 30 min y 1 h y media, el precio de 30 min es la mitad del de 1 h.
- [ ] 3.3.3 Creá **Franja 1**: [día D] 18:00–21:00, "Club Roca", solo **Pádel**, duración **1 h y 2 h**, alumnos **4**, individual **10.000**, grupal **6.000**.
  - **Esperado:** se ve la comisión **10%** en solo lectura y "cliente paga 11.000 / 6.600".
- [ ] 3.3.4 Creá una franja que se pise con la Franja 1 (mismo día, 20:00–22:00).
  - **Esperado:** error "Se pisa con otra franja tuya".
- [ ] 3.3.5 Creá **Franja 2** que cruza la medianoche: [día D+1] 22:00–01:00, solo Tenis, duración **1 h**, alumnos **1** (individual), tarifa 9.000.
  - **Esperado:** muestra "(día siguiente)" y 3 h.
- [ ] 3.3.6 Volvé al perfil e intentá quitar Tenis.
  - **Esperado:** error "Para quitar Tenis primero sacalo de las franjas".
- [ ] 3.3.7 Editá la Franja 2 y poné alumnos **3** sin cargar tarifa grupal.
  - **Esperado:** error de tarifa grupal. Volvé a 1 alumno.

### 3.4 Bloqueos
`/dashboard/trainer/blocks`
- [ ] 3.4.1 El calendario no permite días pasados ni más de 2 años adelante.
- [ ] 3.4.2 Creá un bloqueo de un día sin clases (ej. dentro de 10 días), con motivo.
  - **Esperado:** aparece en la tabla.
- [ ] 3.4.3 Eliminá ese bloqueo.

### 3.5 Publicar
- [ ] 3.5.1 En el Dashboard, "Tu perfil está completo" → **Publicar perfil**.
  - **Esperado:** estado **Publicado**.
- [ ] 3.5.2 **Ocultar perfil** → vuelve a Borrador → publicalo de nuevo.
- [ ] 3.5.3 Como ADMIN, en `/dashboard/notifications` hay un aviso "Entrenador publicado".

### 3.6 Cambiar de vista (el entrenador también es cliente)
- [ ] 3.6.1 Desde el navbar, "Vista de cliente" lleva a la app normal; "Mi panel" lo trae de vuelta. No cambia ni se pierde nada.
- [ ] 3.6.2 En la vista de cliente, ENT-A puede reservar una **cancha** como cualquier cliente.
  - **Esperado:** rigen las reglas de cliente (24 h para cancelar).

---

## 4. Control del admin sobre el entrenador (ADMIN)

`/dashboard/trainers/[ENT-A]`
- [ ] 4.1 Se ven el perfil, las dos franjas, la tarifa y lo que paga el cliente.
- [ ] 4.2 Cambiá la comisión de la Franja 1 a **20**.
  - **Esperado:** la vista previa muestra 12.000 / 7.200. Al guardar, ENT-A ve 20% en su Disponibilidad (sin poder cambiarlo).
- [ ] 4.3 Probá comisión **0** y **150**.
  - **Esperado:** error "Entre 1 y 100".
- [ ] 4.4 Volvé la comisión a **10**.
- [ ] 4.4b **Editar datos:** en el detalle de ENT-A, "Editar datos". Cambiá la foto, el nombre, el teléfono, la descripción y la experiencia.
  - **Esperado:** se guarda; ENT-A lo ve en su panel y en su perfil público. Un teléfono inválido o un nombre vacío da error. El DNI y el email no se pueden cambiar.
- [ ] 4.4c **Publicar / ocultar desde el admin:** con ENT-A en Borrador y completo, "Publicar perfil" lo publica; "Ocultar perfil" lo vuelve a Borrador. Con datos incompletos el botón está deshabilitado. Con un entrenador suspendido no aparece (primero se reactiva).
- [ ] 4.4d ADMIN de sede no puede hacer nada de esto.
- [ ] 4.5 **Suspender** a ENT-B sin motivo.
  - **Esperado:** pide el motivo (mínimo 3 caracteres).
- [ ] 4.6 Suspendé a ENT-B con motivo.
  - **Esperado:** estado Suspendido. En su panel, ENT-B ve el motivo y no puede publicar.
- [ ] 4.7 **Reactivar** a ENT-B.
  - **Esperado:** queda en **Borrador** (tiene que publicar de nuevo).
- [ ] 4.8 En la lista, las columnas CLASES y CANCELACIONES (Entrenador / Alumnos) muestran 0 por ahora.

---

## 5. Buscar y ver entrenadores (CLI-1)

`Más → Entrenadores` (`/entrenadores`)
- [ ] 5.1 Aparece ENT-A (publicado). **No** aparecen ENT-B (borrador) ni un entrenador suspendido.
- [ ] 5.2 Filtrá por deporte Tenis.
  - **Esperado:** aparece ENT-A. Con Fútbol: ninguno.
- [ ] 5.3 Filtrá por el día D.
  - **Esperado:** aparece. Con un día sin franjas: no.
- [ ] 5.4 Tocá **"¿Dónde querés entrenar?"** y elegí la localidad del complejo de una franja de ENT-A (la lista sugiere
  las localidades con complejos; también se puede buscar cualquier otro).
  - **Esperado:** aparece ENT-A, con los días y el precio "Desde" de las franjas de esa localidad. Un entrenador cuyas
    franjas tienen el lugar escrito a mano aparece en la localidad que eligió al guardarlas.
- [ ] 5.4.2 Como **ADMIN**, en **Deportes → Editar Pádel**, mirá "Categorías".
  - **Esperado:** están 8ª a 1ª. Agregá "Inicial", guardá y la columna Clases dice "Sí · 9 categorías". Dos iguales: "Hay categorías repetidas".
- [ ] 5.4.3 Como **ENT-A**, editá una franja **solo de Pádel**: elegí **Femenino** y las categorías **8ª y 7ª**. Guardá.
  - **Esperado:** la tabla muestra "Femenino · 8ª, 7ª". Si tildás también otro deporte, las categorías desaparecen y
    avisa que se eligen en franjas de un solo deporte.
- [ ] 5.4.4 Como **CLI-1**, abrí el perfil de ENT-A y después Entrenadores con **Deporte Pádel**, **Para: Femenino**, **Categoría 7ª**.
  - **Esperado:** el horario muestra los chips "Pádel", "8ª, 7ª" y "Femenino". El filtro encuentra a ENT-A; con
    **Para: Masculino** + 7ª, no. Es informativo: CLI-1 puede reservar igual.
- [ ] 5.4.1 Como **ENT-A**, en Disponibilidad, creá una franja con **"Otro lugar"**: escribí el lugar y no elijas localidad.
  - **Esperado:** no deja guardar: "Elegí la localidad donde das la clase". Elegí Provincia + Localidad y guardá: la
    tabla muestra la localidad debajo del lugar. Una franja vieja sin localidad dice "Sin localidad: editala…".
- [ ] 5.5 Elegí una localidad sin complejos (buscalo por nombre) y después **"Buscar cerca de mí"**.
  - **Esperado:** sin complejos: "No hay entrenadores con clases en complejos de …". Cerca de mí: pide permiso de
    ubicación y elige tu localidad; sin permiso, avisa que elijas a mano. "Todos los lugares" o "Quitar filtros" lo
    sacan. Cambiarlo no cambia la localidad de las promociones de Inicio.
- [ ] 5.6 La tarjeta muestra los deportes, "Da clases los …" y "Desde 6.600 por hora".
- [ ] 5.7 Sin iniciar sesión (incógnito sin cuenta), la lista y el perfil se ven, y al reservar pide iniciar sesión.

### 5.8 Perfil y horarios
Entrá al perfil de ENT-A.
- [ ] 5.8.1 Se ven la descripción, la experiencia y las franjas con lugar y precios finales.
- [ ] 5.8.2 El calendario no deja elegir **hoy**. El primer día es mañana y el último, dentro de 30 días.
- [ ] 5.8.3 Elegí el día D, Pádel, 1 h.
  - **Esperado:** horarios 18:00, 19:00 y 20:00 (**nunca a menos de 24 h**).
- [ ] 5.8.4 Pádel 2 h.
  - **Esperado:** 18:00 y 19:00 (la clase entera tiene que entrar en la franja).
- [ ] 5.8.5 Tenis el día D+1.
  - **Esperado:** 22:00 y 23:00. El día D+2: **00:00** (la parte después de medianoche de la franja anterior).
- [ ] 5.8.6 Si el día D es mañana y los horarios caen a menos de 24 h, no aparecen.

---

## 6. Reservar una clase única

### 6.1 Reserva normal (CLI-1)
- [ ] 6.1.0 En el perfil del entrenador, los horarios muestran "Clases de 1 o 2 h · grupal, hasta 4 alumnos" en cada franja.
- [ ] 6.1.1 Día D, Pádel 1 h, 18:00 → **Reservar**.
  - **Esperado:** el modal muestra entrenador, deporte (grupal, hasta 4), lugar, fecha y hora, total **6.600** y tu saldo.
- [ ] 6.1.2 **Pagar y reservar**.
  - **Esperado:** toast de confirmación. Te lleva a **Mis reservas → Clases**, donde se ve como **Realizada**, "Grupal · 1/4". El saldo baja 6.600. 📧 Email de confirmación.
- [ ] 6.1.3 En **Billetera**, el movimiento dice "Reserva — Clase de Pádel con …".
- [ ] 6.1.4 Como ENT-A: **Mis clases → Próximas** muestra la clase con 1/4 alumnos. En el detalle ve el nombre del alumno y **su tarifa (6.000)**, no la comisión ni el DNI. Le llega el aviso "Clase reservada". 📧 Email.
- [ ] 6.1.5 Como ADMIN: en **Clases** se ve la clase con el email del alumno, la comisión 600 y el total 6.600. También tiene el aviso "Clase reservada".

### 6.2 Clase grupal: sumarse (CLI-2)
- [ ] 6.2.1 Mismo día y Pádel 1 h.
  - **Esperado:** 18:00 muestra "· 3 lugares".
- [ ] 6.2.2 Reservá 18:00.
  - **Esperado:** se suma a la **misma** clase (ENT-A ve 2/4).
- [ ] 6.2.3 CLI-2 intenta Pádel **2 h** a las 18:00.
  - **Esperado:** 18:00 no se ofrece (se pisa con la clase de 1 h).
- [ ] 6.2.4 Tenis a las 18:00 ese día.
  - **Esperado:** no se ofrece (el entrenador ya tiene una clase a esa hora).

### 6.3 Errores
- [ ] 6.3.1 CLI-1 intenta reservar otra vez la misma clase.
  - **Esperado:** el botón dice "ya reservaste" y no deja.
- [ ] 6.3.2 **Saldo insuficiente:** CLI-2 (le quedan unos 8.400) intenta Tenis 11.000.
  - **Esperado:** aviso de saldo insuficiente con lo que falta y el botón de WhatsApp. No se cobra nada.
- [ ] 6.3.3 **Precio cambiado:** CLI-1 abre el modal de una clase y no confirma. ADMIN cambia la comisión de esa franja. CLI-1 confirma.
  - **Esperado:** error "El precio de esta clase cambió a X créditos" y no se cobra.
  - Al terminar, volvé la comisión a 10.
- [ ] 6.3.4 **El entrenador no se reserva a sí mismo:** ENT-A, en vista de cliente, abre su propio perfil.
  - **Esperado:** "Este es tu perfil: no podés reservarte una clase".
- [ ] 6.3.5 **Concurrencia por el último lugar:** editá la franja de Pádel de ENT-A y poné temporalmente **2 alumnos**. El cupo se copia al crear la clase, así que usá un horario **nuevo**, sin clase (ej. 20:00). CLI-1 y CLI-2 abren ese horario en dos navegadores, abren el modal y confirman casi al mismo tiempo. Repetilo con una tercera cuenta (por ejemplo ENT-B en vista de cliente) por el último lugar.
  - **Esperado:** uno reserva; el otro recibe "La clase se llenó" o "Ese horario ya no está disponible", y no se le cobra.
  - Volvé el cupo a 4. Las clases ya creadas mantienen el cupo con el que se crearon.
- [ ] 6.3.6 **Entrenador oculto:** ENT-A oculta su perfil. CLI-1 recarga.
  - **Esperado:** ENT-A no aparece en la lista y su perfil dice "no está disponible". Las reservas ya hechas siguen.
  - Volvé a publicar.

---

## 7. Cancelaciones

- [ ] 7.1 **Cliente con 24 h o más:** CLI-2 cancela su lugar de 6.2.
  - **Esperado:** "Te devolvemos 6.600 (100%)". La reserva queda **Cancelada** ("La canceló el alumno") y el saldo vuelve. ENT-A recibe el aviso "Clase cancelada" (por el alumno). 📧 Email al alumno y al entrenador.
- [ ] 7.2 Se liberó el lugar: el perfil muestra de nuevo "3 lugares" a las 18:00.
- [ ] 7.3 **Cliente con menos de 24 h** ⏳: con una clase que empieza en menos de 24 h, en Mis reservas aparece "Faltan menos de 24 h: ya no se puede cancelar".
- [ ] 7.4 **El entrenador cancela un lugar:** ENT-A → Mis clases → Ver → "Cancelar lugar" **sin motivo**.
  - **Esperado:** pide el motivo. Con motivo: el alumno queda cancelado ("por el entrenador") y recupera el 100%. 📧
- [ ] 7.5 **El entrenador cancela la clase entera:** en otra clase con 2 alumnos → "Cancelar clase" con motivo.
  - **Esperado:** se cancelan todos, cada uno recibe el 100% y el horario queda libre. 📧 A cada alumno.
- [ ] 7.6 **El admin cancela:** ADMIN → Clases → Ver → cancelar un lugar con motivo.
  - **Esperado:** "Cancelada por la administración", 100%.
- [ ] 7.7 **Clase sin alumnos:** si el último alumno cancela, la clase pasa a Cancelada ("Sin alumnos") y el horario se libera.
- [ ] 7.8 **No se cancela una clase terminada** ⏳: en una clase que ya terminó no aparece el botón.
- [ ] 7.9 En Entrenadores (ADMIN), CANCELACIONES suma los lugares cancelados por el entrenador y por los alumnos.

---

## 8. Bloqueos con clases reservadas (ENT-A)

- [ ] 8.1 Bloqueá el día D, que tiene clases.
  - **Esperado:** error "Tenés clases reservadas esos días (…)", con las fechas.
- [ ] 8.2 Bloqueá un día con franja y **sin** clases (ej. D+7).
  - **Esperado:** se crea. Como cliente, ese día no aparecen horarios.
- [ ] 8.3 Un bloqueo del día D+1 no oculta la clase de las **00:00 del D+2** (la parte después de medianoche cae en otro día).
- [ ] 8.4 **Borrá los bloqueos de 8.2 y 8.3** antes de seguir, así no afectan las clases fijas de la sección 9.

---

## 9. Clases fijas

### 9.1 Crear (CLI-1)
- [ ] 9.1.1 Antes, ENT-A bloquea el día de la **tercera semana** de la franja (D+14). En el perfil, elegí el día D, Tenis 19:00 y tildá **"Repetir todas las semanas (clase fija, 8 fechas)"**.
  - **Esperado:** el botón dice "Crear clase fija".
- [ ] 9.1.2 El modal pregunta "¿Cómo querés pagar la clase fija?" con tres opciones (todo / la próxima / solo crear), tu saldo y lo que se cobra ahora.
- [ ] 9.1.3 Elegí **Pagar solo la próxima**.
  - **Esperado:** "Clase fija creada: 7 fechas (1 no estaban disponibles)". La salteada es el día bloqueado y el motivo es "El entrenador no da clases ese día". Se cobran 11.000. 📧 Email con las fechas pendientes y la salteada.
- [ ] 9.1.4 **Mis reservas → Clases** muestra arriba "Clases fijas": Tenis con ENT-A, "Todos los …", 7 próximas, 6 sin pagar. Cada fecha sin pagar dice **"Pendiente de pago"**, tiene "Pagar" y la etiqueta "Clase fija".
- [ ] 9.1.5 ENT-A ve en Mis clases las fechas "clase fija · sin pagar". El aviso dice "reservó una clase fija de Tenis: 7 fechas" (**uno solo**, no siete).
- [ ] 9.1.6 Las fechas sin pagar **ocupan** el horario: otro cliente no ve Tenis 19:00 esos días.

### 9.2 Pagar todo / sin saldo
- [ ] 9.2.1 CLI-2 (poco saldo) crea una clase fija con **Pagar todo**.
  - **Esperado:** la opción aparece deshabilitada ("no te alcanza el saldo"). Si llegara a intentarlo: no se crea nada.
- [ ] 9.2.2 CLI-2 crea una clase fija con **Solo crear las fechas** (Pádel 20:00).
  - **Esperado:** 8 fechas (o 7 con el bloqueo), todas pendientes, sin cobro.

### 9.3 Pagar fechas
- [ ] 9.3.1 CLI-1 paga **una** fecha con "Pagar".
  - **Esperado:** el modal muestra total, saldo y lo que queda. Al pagar: "Pagaste 1 fecha". La fecha pasa a **Realizada**.
- [ ] 9.3.2 **Pagar todo (N)** en la tarjeta de la clase fija.
  - **Esperado:** paga todas juntas o ninguna. Con saldo insuficiente: aviso y no paga ninguna.
- [ ] 9.3.3 **Precio cambiado al pagar:** abrí el modal de pagar, cambiá la tarifa de la franja desde ENT-A y confirmá.
  - **Esperado:** "El precio de esta clase cambió…" y no cobra.

### 9.4 Cancelar la clase fija
- [ ] 9.4.1 CLI-2 → **Cancelar clase fija**.
  - **Esperado:** se cancelan las fechas que faltan **24 h o más**; las más cercanas quedan. La clase fija desaparece de "Clases fijas".
- [ ] 9.4.2 Si tenía fechas pagadas, le vuelve el 100% de esas.
- [ ] 9.4.3 Cancelar **una sola fecha** de una clase fija con "Cancelar" funciona igual que una clase única.

---

## 10. Cambios del entrenador sobre fechas sin pagar

Usá la clase fija de CLI-1 (Tenis 19:00, con fechas pagadas y sin pagar) y la de CLI-2 si la tenés.
Después de cada cambio, ENT-A guarda la franja y CLI-1 recarga **Mis reservas → Clases**.

- [ ] 10.1 **Tarifa:** ENT-A sube la individual de 10.000 a 12.000.
  - **Esperado:** las fechas **pagadas** siguen igual. Las **sin pagar** pasan a 13.200 y muestran "El entrenador cambió esta fecha (precio: antes 11.000)".
- [ ] 10.2 **Lugar:** cambiá "Club Roca" por "Club Nuevo".
  - **Esperado:** las sin pagar muestran el lugar nuevo y "lugar: antes Club Roca". Las pagadas, el viejo.
- [ ] 10.3 **Horario:** 18:00–21:00 → **19:00–22:00**.
  - **Esperado:** las fechas sin pagar de las 19:00 pasan a las **20:00** (conservan su posición dentro de la franja). Las pagadas quedan a las 19:00.
- [ ] 10.4 **Ya no entra:** achicá la franja a 19:00–20:00.
  - **Esperado:** las fechas sin pagar que quedan afuera se **cancelan solas** ("la canceló el sistema").
- [ ] 10.5 **Quitar un deporte** de la franja (ej. Pádel).
  - **Esperado:** las fechas sin pagar de Pádel se cancelan solas. Las pagadas siguen.
- [ ] 10.6 **Borrar la franja:** el aviso del modal explica qué pasa. Al borrar, las fechas sin pagar se cancelan y las pagadas siguen.
- [ ] 10.7 📧 Unos **5 minutos** después del último cambio, CLI-1 recibe **un solo email** con todos los cambios (antes → ahora o cancelada).
- [ ] 10.8 ENT-A recibe un aviso agrupado de las cancelaciones automáticas.
- [ ] 10.9 Las fechas a **menos de 24 h** no se mueven ni cambian de precio.

---

## 11. Procesos automáticos ⏳

- [ ] 11.1 **Impagas:** cuando a una fecha sin pagar le faltan menos de 24 h, a la hora siguiente se cancela sola.
  - **Esperado:** en Mis reservas, "Cancelada · la canceló el sistema". ENT-A y ADMIN reciben "Clase cancelada automáticamente". 📧 Email al alumno.
- [ ] 11.2 Una fecha sin pagar que ya empezó no muestra "Pagar" ("No se pagó").
- [ ] 11.3 **Recordatorio:** unas 2 h antes de una clase pagada, al alumno le llega un 📧. ENT-A recibe un 📧 y el aviso "Tu próxima clase" (**una vez** por clase, aunque tenga varios alumnos).
- [ ] 11.4 **Clase terminada:** hasta 5 minutos después del fin, la reserva pagada pasa a **Completada** (en Mis reservas y en Mis clases, Historial). ADMIN recibe "Comisión generada en clases de …".

---

## 12. Dinero del entrenador

Necesita al menos una clase pagada y **terminada** (11.4).

### 12.1 Billetera (ENT-A)
`/dashboard/trainer/wallet`
- [ ] 12.1.1 "Disponible para cobrar" = suma de **sus tarifas** de las clases terminadas (sin comisión). "Ganado este mes" igual.
- [ ] 12.1.2 Los movimientos dicen "Clase dada — Clase de … · alumno". Los filtros por fecha y tipo y los totales funcionan.
- [ ] 12.1.3 La comisión **no** aparece en ningún lado.

### 12.2 Solicitar y rechazar
- [ ] 12.2.1 **Solicitar pago → Otro monto** mayor que lo disponible.
  - **Esperado:** error. Con un monto válido: queda "Pendiente" y el botón se deshabilita.
- [ ] 12.2.2 ADMIN recibe "Solicitud de pago: ENT-A". Al tocarlo, va a Créditos → Solicitudes de pago → **Entrenadores**.
- [ ] 12.2.3 ADMIN → **Rechazar** sin motivo.
  - **Esperado:** no deja. Con motivo: ENT-A ve la solicitud "Rechazada" con el motivo, recupera el disponible y recibe el aviso. ADMIN **no** ve ese aviso de rechazo.

### 12.3 Pagar
- [ ] 12.3.1 ENT-A pide **todo lo disponible**. ADMIN → **Registrar pago** sin transferencia ni comprobante.
  - **Esperado:** el botón queda deshabilitado.
- [ ] 12.3.2 Pagá con **comprobante** (PDF o imagen de menos de 5 MB).
  - **Esperado:** la solicitud queda Pagada. ENT-A recibe "Pago recibido", su disponible baja y en sus movimientos puede **abrir el comprobante**.
- [ ] 12.3.3 Probá un archivo de más de 5 MB o un `.docx`.
  - **Esperado:** error.
- [ ] 12.3.4 **Pago directo** (sin solicitud) desde "Saldo por entrenador → Pagar", con número de transferencia.
- [ ] 12.3.5 Con una solicitud pendiente, el pago directo no puede tocar lo ya solicitado.
- [ ] 12.3.6 "Pagos realizados" lista los pagos, con filtros por fecha y por número de transferencia, y el total.

### 12.4 Balances (ADMIN)
`/dashboard/balances`
- [ ] 12.4.1 "Pagado a entrenadores" y "Pendiente de pagar a entrenadores" coinciden con lo hecho. "ya solicitados" muestra lo pendiente.
- [ ] 12.4.2 "Comisión de la empresa" incluye la comisión de las clases terminadas.
- [ ] 12.4.3 **No** aparece el cartel rojo de que no cuadra.

---

## 13. Avisos: quién ve qué

Revisá `/dashboard/notifications` y la campana (punto azul) con cada rol.

| Aviso | ADMIN | ENT-A | SEDE |
|---|---|---|---|
| Entrenador publicado | ✅ | — | ❌ |
| Clase reservada / clase fija reservada | ✅ | ✅ | ❌ |
| Clase cancelada (dice quién) | ✅ | ✅ | ❌ |
| Cancelada automáticamente | ✅ | ✅ | ❌ |
| Recordatorio "Tu próxima clase" | ❌ | ✅ | ❌ |
| Solicitud de pago del entrenador | ✅ | — | ❌ |
| Pago recibido / solicitud rechazada | ❌ | ✅ | ❌ |
| Comisión generada (clases) | ✅ | ❌ | ❌ |

- [ ] 13.1 La tabla se cumple.
- [ ] 13.2 Lo que hizo uno mismo aparece como leído. Por ejemplo, ENT-A cancela y su propio aviso no tiene punto azul.
- [ ] 13.3 Al tocar un aviso de clase, ENT-A va a **Mis clases** y ADMIN a **Clases**.
- [ ] 13.4 "Marcar todo como leído" funciona por usuario: ADMIN marca todo y ENT-A sigue viendo los suyos sin leer.

---

## 14. Estadísticas

- [ ] 14.1 **ADMIN → Estadísticas → Entrenadores:** Reservas (con "X canceladas"), Realizadas, Completadas, Ingresos de entrenadores, Comisión de clases, Canceladas por el entrenador o por los alumnos, Por deporte, Por entrenador y Por día.
- [ ] 14.2 Cambiá el período (Hoy / Ayer / 7 días / 30 días / Personalizado / Todo) y los filtros por entrenador y deporte. Los números cambian de forma coherente.
- [ ] 14.3 Una clase de 23:00 a 00:00 cuenta como **actividad** el día que empieza y como **dinero** el día que termina.
- [ ] 14.4 Las fechas de clase fija que nunca se pagaron **no** cuentan como reservas.
- [ ] 14.5 **ENT-A → Estadísticas:** lo mismo, solo lo suyo y **sin comisión** ni "Por entrenador".
- [ ] 14.6 **SEDE → Estadísticas:** **no** aparece la pestaña Entrenadores.
- [ ] 14.7 **CLI-1 → Más → Estadísticas:** aparece "Clases con entrenadores" con Clases, Realizadas, Completadas y Canceladas.

---

## 15. Permisos y seguridad

- [ ] 15.1 **SEDE** no tiene en el menú Entrenadores, Clases ni nada de entrenadores. Escribiendo a mano `/dashboard/trainers`, `/dashboard/classes` o `/dashboard/trainer/wallet`, no entra.
- [ ] 15.2 **SEDE** en Créditos o Balances: no tiene acceso (es del admin general).
- [ ] 15.3 **ENT-A** no puede entrar a `/dashboard/trainers`, `/dashboard/classes`, `/dashboard/points` ni `/dashboard/balances`.
- [ ] 15.4 **CLI-1** escribe `/dashboard`.
  - **Esperado:** no entra.
- [ ] 15.5 ENT-A no ve la billetera ni las clases de ENT-B.
- [ ] 15.6 La comisión solo la cambia el ADMIN: en la pantalla del entrenador no existe el campo.

---

## 16. Celular y diseño

Abrí la app en el celular, o con el navegador en modo celular (F12 → ícono de teléfono).
- [ ] 16.1 Barra de abajo: Inicio, Canchas, Mis reservas, Billetera, Más. En **Más** aparece **Entrenadores**.
- [ ] 16.2 El perfil del entrenador, el modal de reserva y el de clase fija se usan bien en el celular. Los botones ocupan todo el ancho.
- [ ] 16.3 Mis reservas → Clases se lee bien: tarjetas, botones Pagar y Cancelar.
- [ ] 16.4 El panel del entrenador funciona en el celular: menú, Mis clases y Billetera.
- [ ] 16.5 Tema claro y oscuro: los textos se leen y los desplegables tienen fondo blanco en modo claro.
- [ ] 16.6 No hay campos de fecha u hora del navegador (todos son los de la app) ni flechas en los números.

---

## 17. Regresión: lo de canchas sigue igual

- [ ] 17.1 CLI-1 reserva una **cancha** y la paga con créditos.
- [ ] 17.2 Crea un **turno fijo** de cancha con "pagar solo la próxima" y paga otra fecha.
- [ ] 17.3 Cancela una reserva de cancha con 24 h o más y recibe el 100%.
- [ ] 17.4 SEDE ve sus reservas, su Billetera y sus notificaciones como antes.
- [ ] 17.5 ADMIN: Balances, Créditos → Complejos y Estadísticas → Canchas funcionan como antes.
- [ ] 17.6 Mis reservas: las pestañas Reservas y Turnos fijos funcionan como antes.

---

## 17d. Mi Perfil: términos y eliminar cuenta

- [ ] 17d.1 **Mi Perfil → Legal → Leer** abre los términos y condiciones (sección 8 explica la eliminación de cuenta).
- [ ] 17d.2 **Eliminar mi cuenta** con una reserva próxima: la ventana lista el motivo y solo tiene *Entendido*.
- [ ] 17d.3 **ENT/ADMIN:** la ventana dice que pidan la baja a la administración.
- [ ] 17d.4 Cliente **sin pendientes** (usar uno de prueba): contraseña mal → "La contraseña no es correcta"; sin escribir ELIMINAR el botón está apagado. Con todo bien: se cierra la sesión, no puede volver a entrar y su nombre figura como "Cuenta eliminada" en el historial del admin.

## 17c. Trabajo realizado en la clase

- [ ] 17c.1 **ENT → Mis clases → Historial:** una clase ya empezada dice **Sin cargar** en *Trabajo realizado*. En **Ver** hay un cuadro para escribirlo; **Guardar** lo graba y la tabla lo muestra.
- [ ] 17c.2 En una clase **futura** no aparece el cuadro. En una cancelada tampoco.
- [ ] 17c.3 **CLI** (alumno de esa clase): en **Observaciones** ve *Trabajo realizado en tus clases* con el texto.
- [ ] 17c.4 **ADMIN → Clases → Ver:** ve el texto, sin poder editarlo. Borrar el texto (vacío + Guardar) lo saca de todos lados.

## 17b. Categoría y observaciones de alumnos

- [ ] 17b.1 Para que aparezca categoría: una franja de **un solo deporte** con categorías (ej. Pádel 7ª), una clase reservada en esa franja y ya terminada.
- [ ] 17b.2 **ENT → Alumnos:** el alumno muestra "Pádel · 7ª" en **Categoría**. Sin categorías en la franja muestra "—".
- [ ] 17b.3 **Observaciones → Agregar** un texto. Queda en la lista y el botón muestra "(1)".
- [ ] 17b.4 Editala y borrala. Más de 1000 caracteres no se puede escribir.
- [ ] 17b.5 **CLI:** en el menú → **Observaciones** aparece "Observaciones de tus entrenadores" con el texto y el nombre del entrenador. En Mis reservas → Clases, cada clase muestra su categoría.
- [ ] 17b.6 Tras 17b.3, el **CLI** ve un punto azul en el avatar (o el botón de menú del celular) y en **Observaciones**. Al abrir Observaciones el punto se apaga y no vuelve solo. Si el entrenador edita la observación, vuelve a aparecer.
- [ ] 17b.6b **ENT → Alumnos → Actividades:** agregá, editá y borrá una actividad. Los contadores de "Observaciones" y "Actividades" van separados. El **CLI** la ve en **Observaciones → Actividades para practicar** y le prende el punto azul.
- [ ] 17b.7 Un cliente sin observaciones no ve esa sección.
---

## Registro de fallas

| Caso | Qué hice | Qué esperaba | Qué pasó | Captura |
|---|---|---|---|---|
| | | | | |
