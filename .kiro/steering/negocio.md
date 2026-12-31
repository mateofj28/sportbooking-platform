# Reglas de negocio — SportBooking

Plataforma de reserva de canchas deportivas. Negocio en Argentina (zona UTC-3, moneda ARS, todo en español).

## Estados de una reserva (modelo de negocio)

De cara al usuario/admin existen **3 estados**:

- **Realizada**: el usuario creó y pagó la reserva, pero todavía NO usó el turno (turno futuro, aún no finalizó).
- **Completada**: el usuario ya usó el turno que compró (el turno ya finalizó).
- **Cancelada**: el usuario canceló un turno que había pagado.

Relación clave:
`Reservas (total) = Realizadas + Completadas + Canceladas`

> Nota de implementación: en la base, "Realizada" es una reserva `CONFIRMED` + `paymentStatus = PAID` cuyo turno no pasó; "Completada" es `COMPLETED` (o pagada cuyo fin ya pasó). No exponer los estados internos de Prisma al usuario; usar siempre los 3 nombres de negocio.

## Tarjetas de resumen / estadísticas

- **Reservas**: total de reservas hechas por los usuarios = Realizadas + Completadas + Canceladas (INCLUYE canceladas).
  - Subtexto: "X canceladas".
- **Realizadas**: pagadas cuyo turno aún no pasó.
- **Completadas**: turnos ya usados (finalizados).
- **Ingresos**: ver abajo.
- **Confirmación**: de TODAS las reservas, qué proporción NO se canceló = (Realizadas + Completadas) / Total, donde Total = Realizadas + Completadas + Canceladas. Si no hay canceladas → 100%. Subtexto: "X canceladas".

## Dinero / ganancias

- La **ganancia del complejo** es el **precio base** (`basePrice`), SIN la comisión de la empresa. Nunca usar `totalPrice` para ingresos del complejo.
- La **comisión de la empresa** (`commissionAmount`) se muestra aparte y solo al admin general.
- El **% de comisión** (`pricing.profit_percent`) lo define **solo el admin general**. La base lo garantiza
  (trigger `guard_pricing_commission`, migración 063): el admin de sede no puede cambiarlo, y si crea una tarifa
  recibe el % vigente de esa cancha (si no, el de otra cancha de su complejo; si no hay, 10%).
- El ingreso/comisión se **reconoce cuando el turno YA finalizó** (turno pagado + `endDatetime` ya pasó), no al momento de pagar.
- La tarifa es **precio por turno fijo** (no por hora, no se multiplica por duración).

## Zona horaria (Argentina, UTC-3)

- El día al que pertenece una reserva se determina en **hora de Argentina** (restar 3h al instante UTC antes de sacar la fecha).
- **Actividad/conteos** (reservas, realizadas, canceladas, ocupación) se agrupan por el **día de INICIO** del turno (en hora AR).
- **Dinero** (ingresos, comisión, completadas a efectos de reconocimiento) se reconoce por el **día de FIN** del turno (en hora AR). Un turno que empieza 23:00 y termina 00:30 cuenta su ingreso al día siguiente.
  - El día de fin se toma del **último instante jugado** (`endDatetime - 1µs`): un turno 23:00 → 00:00 termina ese
    mismo día y cuenta su ingreso ese día, no el siguiente (migración 036).
- "¿El turno ya terminó?" se evalúa comparando instantes absolutos (`endDatetime <= now`); esto es correcto sin importar la zona.
- Los rangos de período (hoy/ayer/semana/mes/personalizado) se cortan a **medianoche hora Argentina**.
  - "Semana" = hoy + los 6 días anteriores; "Mes" = hoy + los 29 días anteriores (días AR completos, no `now - 7/30 días`).
- Los gráficos por día del frontend usan días AR (`todayAr()`), nunca la zona del navegador.
- Admin de sede: en estadísticas todo el dinero es **precio base**; la comisión vale 0 (migración 037).

## Cambio de tarifa y turnos fijos

- Cada reserva guarda su precio al crearse. Cambiar una tarifa NO cambia reservas pagadas, pasadas, canceladas
  ni reservas únicas.
- Excepción: las fechas de **turno fijo** `CONFIRMED` + impagas + con inicio a **más de 48 h** se recalculan con la
  tarifa vigente (sube o baja). 48 h porque el cron cancela impagas a < 24 h y el cliente cancela con ≥ 24 h:
  así siempre tiene al menos un día para pagar o cancelar.
- Si una fecha queda sin tarifa que la cubra, conserva su precio.
- Se avisa al cliente por email (`cron-notify-price-changes`, agrupa cambios seguidos: un solo aviso tras 5 min sin
  cambios; si vuelve al precio original, no avisa) y en la app ("antes / ahora", tabla `booking_price_changes`).
- Al pagar, nunca se cobra un monto distinto del que el cliente ve: `mark-paid` recibe `expected_total` y responde
  409 si el precio cambió.
- Implementación: `reprice_pending_recurring` + trigger `pricing_changed_reprice` (migraciones 029 y 030).

## Publicidad

- Se muestra **"Todo el país"** o en **localidades específicas**. No se segmenta por provincia.
- Unidad local = localidad de Georef (incluye partidos de Buenos Aires y comunas de CABA). En Santiago del Estero y
  Santa Cruz, que no tienen localidades en Georef, se usan sus departamentos. Catálogo: `ar_localities` (2.116,
  códigos `mun-<id>` / `dep-<id>`), generado por `frontend/scripts/build-ar-localities.mjs`.
- Se elige según la localidad en la que el cliente **está ahora**, por GPS (no el perfil). Las coordenadas se
  convierten a localidad en el dispositivo y no se envían.
- Sin ubicación precisa (sin permiso de GPS, zona rural fuera de toda localidad o fuera de Argentina) el cliente ve
  solo las nacionales. La IP no se usa: solo da la provincia.
- Hasta 500 localidades por publicidad (Córdoba tiene 427).

## Cancelación

- El cliente solo puede cancelar con **24 horas o más de anticipación** al inicio del turno. Los administradores no tienen ese límite.
- Al crear una reserva (única o turno fijo) cuyo inicio está a menos de 24h, avisar con un modal que no se podrá cancelar.

## Flujo de trabajo

- Backend NestJS + Prisma/Postgres (Railway). Frontend Next.js + HeroUI (Vercel).
- Verificar build antes de commitear: backend `npx nest build`, frontend `npx next build`.
- Commit + push a `main` por cada cambio, **a los dos remotos** (`origin` y `sportarg`). Ver `git-push.md`.

## Administradores que reservan como clientes

- Un **ADMIN general** o un **VENUE_ADMIN** también puede usar la app como cliente: ver canchas, reservar, pagar y
  ver sus propias reservas. El admin de sede puede reservar en **cualquier complejo**, incluidos los de otros.
- La app tiene dos contextos, definidos por la ruta: `/dashboard/*` es la gestión del negocio; todo lo demás es la
  vista de cliente. El navbar ofrece el cambio entre ambos ("Panel de administración" / "Vista de cliente").
- "Mis Reservas" y "Turnos fijos" muestran **solo las reservas del propio usuario** (filtro explícito por `user_id`),
  nunca el alcance de administración. El panel de administración sigue viendo todo su alcance.
- Una reserva propia de un administrador se rige por las **reglas de cliente**: se puede cancelar solo con 24 horas
  o más de anticipación. Cancelar la reserva de otra persona no tiene ese límite (ADMIN: cualquiera; VENUE_ADMIN:
  las de su complejo).
- Precio y comisión son los **normales**; no hay trato especial para el admin ni para su propio complejo.
- **Datos del cliente:** el VENUE_ADMIN ve el **nombre y el email** del cliente (el email le sirve para ubicarlo
  en "Reserva Manual"); **DNI y teléfono son solo del ADMIN general**, y el admin de sede no puede buscar por esos
  datos. Se aplica en la base, no solo en pantalla: `admin_list_bookings` (031/032), la vista `profile_directory`
  (032: nombre y email de otras personas; el admin de sede ya no lee `profiles` directo, 033) y
  `admin_lookup_client` (búsqueda exacta: email para ambos admins, DNI solo el general).
- **Reserva manual:** un admin puede crear una reserva a nombre de un cliente (ADMIN en cualquier complejo,
  VENUE_ADMIN solo en el suyo). Queda **pendiente de pago** y la paga el cliente desde su cuenta.
- **Cancelación automática por falta de pago** (`cron-cancel-unpaid`, cada hora): toda reserva sin pagar (fecha de
  turno fijo o reserva manual) se cancela cuando faltan menos de 24 h para el turno, **solo si existía desde antes
  de ese límite** (el cliente tuvo tiempo de pagar). Una reserva creada a menos de 24 h del turno no se cancela sola.
  Nunca se cancela una reserva que se pagó a último momento (el UPDATE vuelve a exigir que siga impaga).
- **El pago lo hace solo el titular de la reserva**, desde su vista de cliente. Ni el ADMIN general ni el VENUE_ADMIN
  pagan ni marcan como pagada la reserva de otra persona: el panel de administración NO ofrece "Marcar como pagada".
  Un admin sí paga sus propias reservas (ahí actúa como cliente).
- Regla técnica: la autorización de reservas vive en `supabase/functions/_shared/permissions.ts`
  (`canManage`, `appliesClientRules`, `canPay`). "Lo mío" siempre se puede; "lo ajeno" depende del rol,
  salvo el pago (`canPay`): solo el titular.

## Perfil del usuario

- **Legal y baja** (Mi Perfil, migraciones 109 y 110): la sección *Legal* lleva a /terminos. *Eliminar cuenta* **anonimiza** (no borra filas:
  reservas, créditos y cuotas son registros de dinero): se borran nombre, DNI, teléfono, foto, email y datos de los hijos, la cuenta
  queda inactiva y bloqueada en Auth, y el email se libera. Pide **contraseña** y escribir **ELIMINAR** (Edge Function `delete-account`).
  Solo los **clientes** se eliminan solos; admin y entrenador piden la baja a la administración. **Se bloquea** si hay reservas de cancha
  o clases próximas, hijos postulados/inscriptos, cuotas de escuela pendientes o si es parte del equipo de una escuela. Los créditos
  disponibles **se pierden** (se avisa antes). Funciones: `account_deletion_status`, `account_deletion_blockers`, `anonymize_account`.

- En "Mi Perfil" el usuario (cliente o admin de sede) edita su **teléfono** (con `PhoneInput`: país + validación)
  y su **email**. **Nombre y apellido** se muestran como texto (fijos; los corrige el admin general).
- El email se cambia por Supabase Auth (`auth.updateUser`), que manda un link de confirmación; al confirmarlo, el
  trigger `on_auth_user_email_changed` (migración 040) lo copia a `profiles.email`. Nunca escribir `profiles.email` directo.
- **Foto de perfil**: en "Mi Perfil" se toca el avatar para subirla (JPG, PNG o WebP, hasta 5 MB) o "Quitar foto".
  Va al bucket `avatars/<id del usuario>/` y a `profiles.avatar_url`; la base solo acepta fotos de esa carpeta
  (`guard_profile_avatar`, migración 099). El avatar de la barra de arriba sale de `profiles`, no de los datos de Auth.
- La base lo garantiza (`guard_profile_update`, migraciones 039/040): por la API, quien no es ADMIN general solo puede
  cambiar teléfono, foto y provincia de su propio perfil. Nunca su rol, sede, estado, DNI ni nombre.
- Formato de teléfono guardado: `+<código> <número>` (8 a 11 dígitos en el número).

## Ubicación de los complejos

- Cada complejo pertenece a una **localidad** del catálogo oficial (`ar_localities`, el mismo de la publicidad y de
  "¿Dónde querés jugar?"). Se guarda en `venues.locality_code`; la base completa `city` (nombre de la localidad) y
  `state` (provincia) con el trigger `venue_fill_municipality` (migración 041).
- En la interfaz la palabra es siempre **"Localidad"**, nunca "Municipio" ni "Ciudad" (cambio pedido por el dueño; la base conserva `municipality`/`locality_code` internamente). Formularios: `MunicipalityFields`.

## Billetera de créditos (spec `.kiro/specs/billetera-créditos`)

- En la interfaz la palabra es siempre **"créditos"** (antes "créditos", migración 051). Los nombres internos del código y la base (`wallet_*`, `formatPoints`, `fmt_points`) no cambian.

- **1 crédito = 1 ARS.** Los créditos son el **único medio de pago** de las reservas y no vencen. Montos siempre enteros:
  la comisión se redondea al peso y las tarifas son pesos enteros (CHECK en `pricing`).
- **Recarga manual**: el cliente escribe por WhatsApp a **+54 9 2984 33-9319** ("quiero comprar X créditos"), transfiere,
  y el admin general carga los créditos en Panel → Créditos (motivo **opcional**, migración 048). Restar nunca deja saldo negativo.
- **Reserva propia**: se paga con créditos **al crearla** (`create_booking_paid`); sin saldo se bloquea (402). Sin pago parcial.
- **Turno fijo propio**: al crearlo el cliente elige **pagar todo**, **pagar solo la próxima fecha** o **solo crearlo**
  (`create-recurring` `pay_mode` ALL/NEXT/NONE, migración 054). El cobro es todo o nada con el turno: si el saldo no
  alcanza, no se crea nada. Las fechas sin pagar se pagan con el botón Pagar y se cancelan solas a menos de 24 h.
- **Reserva manual o turno fijo de un admin para un cliente**: quedan pendientes y **el titular los paga** con créditos.
- **Los créditos no se devuelven en dinero ni se transfieren entre usuarios, y no vencen.** En Mi billetera las
  preguntas frecuentes dicen "no son reintegrables": significa en dinero; el texto está aprobado así.
- **Cancelación**: se mantiene la regla de 24 h para el cliente (también al cancelar una serie: las fechas a menos de
  24 h se mantienen). Cancele quien cancele, se devuelve el **100% de lo pagado** (`cancel_booking`).
- **Sede**: suma el **precio base** recién cuando el turno pasa a *Completada* (trigger `credit_venue_on_complete`, una
  sola vez). Los turnos pagados pasan a *Completada* hasta 5 minutos después de terminar (`complete_past_bookings`,
  pg_cron cada 5 min, dentro de la base; migración 050). La comisión queda como ganancia de la empresa. Una cancelación nunca toca la billetera de la sede.
- **Pagos a complejos a pedido** (migración 045; reemplaza la liquidación mensual):
  - Saldo de la sede = turnos jugados − pagos recibidos. **Disponible** = saldo − lo ya solicitado.
  - El admin de sede **solicita el pago cuando quiera** (Panel → Billetera): todo lo disponible u otro monto (> 0,
    hasta lo disponible). **Una sola solicitud pendiente** por complejo a la vez.
  - El admin general (Panel → Balances) la **paga** por el monto pedido, o la **rechaza con motivo** (el monto
    vuelve al disponible). También puede **pagar sin solicitud**, hasta lo disponible (no toca lo ya solicitado).
  - Todo pago lleva número de transferencia y/o comprobante (bucket privado `settlement-receipts`).
  - Avisos in-app (migración 047, por triggers): `PAYOUT_REQUESTED` al admin general; `PAYOUT_PAID` y
    `PAYOUT_REJECTED` (con el motivo) al admin de la sede. A quien hizo la acción se le marca como leído.
- **Integridad**: todo movimiento es una fila inmutable (`wallet_transactions`, `venue_ledger`); nadie escribe por la
  API. Los créditos solo se mueven con las funciones de la migración 043. Un usuario con movimientos no se borra: se desactiva.
- Pantallas: cliente "Mi billetera" (`/wallet`, saldo en el navbar); admin de sede "Billetera"; admin general "Créditos" y "Balances".

## Entrenadores (spec `.kiro/specs/entrenadores`) — Etapa 1: alta y panel

- Rol **TRAINER**. Lo crea solo el admin general (Entrenadores → "Nuevo entrenador", o Usuarios con rol
  Entrenador); nombre, email, contraseña, **teléfono y DNI obligatorios**. La ficha arranca en **Borrador**.
- Estados de la ficha: **Borrador** → **Publicado** (lo hace el entrenador) → **Suspendido** (solo el admin general,
  con motivo de 3 a 300 caracteres). Reactivar vuelve a **Borrador** y el entrenador publica de nuevo.
  Solo un perfil Publicado es visible para los clientes.
- Para publicar hace falta: al menos un deporte, al menos una franja, tarifa grupal en las franjas con deportes
  grupales y que todos sus deportes sigan admitiendo clases. Si deja de cumplirse estando publicado, vuelve a Borrador.
- Deportes: el admin general habilita las clases por deporte (`classes_enabled`), sus duraciones en horas
  (`class_durations`, 1 a 8) y el cupo (`class_max_students`; 1 = individual, más de 1 = grupal).
- Franjas semanales: horas en punto, pueden cruzar la medianoche, no se pueden pisar entre sí (toda la semana,
  domingo → lunes incluido). Cada franja tiene lugar (texto libre), deportes del perfil, tarifa individual y
  tarifa grupal (por alumno). Tarifas **por hora**, en créditos.
- **Comisión por franja**: la define solo el admin general (`admin_set_slot_commission`, 1 a 100%). El entrenador
  la ve en solo lectura con el precio final (`tarifa + round(tarifa × % / 100)`). Una franja nueva toma la
  comisión de su franja modificada más recientemente (10% si es la primera).
- Bloqueos: días completos (hora AR), desde hoy y hasta 2 años hacia adelante.
- Todo lo del entrenador se escribe por funciones de la base (`trainer_*`, `admin_*`), nunca tablas directo.
- El **admin de sede no ve nada** de entrenadores. El entrenador no ve nada del negocio de canchas: su panel
  (`/dashboard`) solo tiene Inicio, Disponibilidad, Bloqueos, Mi perfil de entrenador y Ayuda. En la vista de
  cliente reserva canchas con las reglas de cliente, como los administradores. Cambiar de vista no cambia datos.

### Categorías y "¿Para quién es la clase?" (migración 102)

- Cada deporte tiene su **propia lista de categorías** (niveles), que define el admin general en **Deportes → Editar**
  (`admin_set_sport_categories`). Pádel arranca con **8ª a 1ª** (8ª principiante, 1ª el nivel más alto); los demás
  deportes se completan caso por caso. Sacar una categoría que usa alguna franja la desactiva (la franja la conserva).
- En cada franja el entrenador elige **para quién es: Masculino, Femenino o Mixto** (una opción; las franjas viejas
  quedaron Mixto) y, si la franja es de **un solo deporte** con categorías, **una o varias categorías** (opcional).
  Con varios deportes no se eligen categorías. La base lo valida (`trainer_save_slot`).
- Es **informativo**: no impide reservar a nadie. Se ve en el perfil del entrenador ("Pádel · 7ª, 8ª · Femenino") y en
  Entrenadores se filtra por **Para** (Femenino / Masculino incluyen las mixtas) y **Categoría** (con un deporte elegido).

### Categoría y observaciones de los alumnos (migración 103)

- En **Alumnos** del entrenador, cada alumno muestra su **categoría por deporte** ("Pádel · 7ª, 8ª"). Es **automática**:
  sale de las categorías de las franjas de las clases que ya completó con ese entrenador. Cada clase guarda una copia de
  las categorías de su franja al crearse (`trainer_class_categories`), así editar o borrar la franja no cambia el
  historial. Si la franja no tenía categorías, o la clase es anterior, no aporta ninguna ("—").
- Una categoría usada por alguna clase no se borra desde Deportes: se desactiva.
- **Observaciones**: el entrenador las deja sobre un alumno que ya completó una clase con él (1 a 1000 caracteres). Las ven
  **el entrenador y el alumno** (en **Observaciones** (menú del avatar / "Más"), sección "Observaciones de tus entrenadores"); solo el autor las edita
  o borra. Una observación nueva (o editada) le prende al alumno un **punto azul** en **Observaciones** del menú (y en el avatar / botón de menú);
  se apaga al abrir Observaciones (student_seen_at, migración 104; my_trainer_notes_unseen,
  mark_trainer_notes_seen). Sin email. El admin general y el de sede no tienen vista nueva.
- **Actividades** (migración 107): el entrenador también deja **actividades** a un alumno (lo que tiene que practicar), con
  el botón "Actividades (N)" de Alumnos. Funcionan igual que las observaciones (mismo límite, mismas reglas, mismo
  punto azul) y se guardan en la misma tabla con `kind = ACTIVITY`. El alumno las ve en Observaciones,
  "Actividades para practicar". Funciones: `trainer_list_student_notes`,
  `trainer_save_student_note`, `trainer_delete_student_note`, `my_trainer_notes`.
### Trabajo realizado en la clase (migración 108)

- El entrenador escribe **qué se hizo** en cada clase (hasta 1000 caracteres) desde Mis clases → Ver (`trainer_set_class_work`).
  Solo cuando la clase **ya empezó** y no está cancelada; texto vacío lo borra. Lo ven el entrenador, el admin general (solo
  lectura) y los alumnos que reservaron esa clase (Observaciones → "Trabajo realizado en tus clases"). La tabla de Mis clases tiene la columna
  \"Trabajo realizado\" con \"Sin cargar\" cuando la clase ya pasó y falta escribirlo. Sin aviso al alumno por ahora.

### Etapa 2: reservar una clase única

- El cliente busca en **Entrenadores** (`/entrenadores`, menú "Más"): solo perfiles publicados, filtros por deporte,
  día y **"¿Dónde querés entrenar?"** (localidad), resueltos y paginados en la base (`search_trainers`, migración 100;
  ya no hay filtro de precio). La localidad de cada franja es la de su **complejo** (`venues.locality_code`) o, si
  el lugar está escrito a mano, el que eligió el entrenador (`trainer_slots.locality_code`, obligatorio al guardar
  una franja sin complejo, migración 101). Las franjas viejas sin localidad no entran en el filtro hasta editarlas. Se elige de la lista (sugiere las localidades con complejos y
  busca cualquiera) o con "Buscar cerca de mí" (GPS, en el dispositivo). No cambia la localidad de las promociones.
- Horarios (`trainer_availability` / `class_options`): inicio en pasos de 1 h dentro de una franja que da ese
  deporte (incluye la parte después de medianoche de la franja del día anterior); la clase entera entra en la
  franja; **desde 24 h y hasta 30 días** (hora AR); sin bloqueos en ningún día que toque la clase.
- Grupales: la primera reserva define la clase (inicio, deporte y duración). Los siguientes se suman si coincide
  todo y hay cupo ("X lugares"). Cualquier otra clase que se pise deja el horario fuera.
- Precio de una clase: `base = tarifa (individual o grupal por persona) × horas`,
  `comisión = round(base × % / 100)`, `total = base + comisión`. Se paga **al reservar** con créditos
  (`book_class`, todo o nada, `expected_total`); la clase queda Realizada.
- La base garantiza: una sola reserva por cliente y clase, cupo con la fila bloqueada, reservas del mismo
  entrenador serializadas, `EXCLUDE` contra dos clases a la vez, el entrenador no se reserva a sí mismo.
- Cancelar (`cancel_class_booking`): la base decide el rol. **Su propia reserva** = reglas de cliente (24 h o más,
  motivo opcional). **El entrenador de la clase** o **el admin general** = en cualquier momento, motivo
  obligatorio (3 a 300). Siempre 100% de devolución en la misma transacción. Una clase sin alumnos se cancela sola
  y libera el horario. El entrenador o el admin pueden cancelar la clase entera (`cancel_trainer_class`).
- Bloquear días con clases reservadas se rechaza y dice cuáles (E16).
- Dinero: mismos movimientos de billetera que las canchas (`BOOKING_PAYMENT` / `BOOKING_REFUND`) con
  `class_booking_id`; los totales de Balances siguen cuadrando. Hasta la Etapa 4 (pago a entrenadores), lo cobrado
  por clases jugadas figura en Balances como "gastado no jugado".
- El entrenador ve sus alumnos (con teléfono, sin DNI ni email; ver "Cambio (migración 076)") y su tarifa; el admin general ve todo (email, comisión, total).
  El admin de sede no ve nada.

### Etapa 3: clases fijas y cambios del entrenador

- **Clase fija** (`book_class_series`): desde el horario elegido (primera fecha: 24 h a 30 días), 8 fechas semanales
  a la misma hora AR. Las fechas que no se pueden (bloqueo, ocupado, llena, ya reservada) se saltean y se
  informan; si no se puede ninguna, no se crea nada. Pago al crear: **todo / solo la próxima / nada**, todo o nada.
  Las fechas sin pagar **ocupan** el lugar.
- Pagar fechas (`pay_class_booking`, `pay_class_bookings_batch`, Edge `pay-class-bookings`): solo el titular, antes
  del inicio, con `expected_total` (si el precio cambió, no se cobra).
- Fechas sin pagar: mismas dos reglas que las canchas (`cancel_unpaid_class_bookings`, desde `cron-cancel-unpaid`):
  ya empezó → se cancela; empieza en menos de 24 h y existía antes de ese límite → se cancela. Rol `SYSTEM`.
- Cancelar la serie (`cancel_recurring_class`): la propia → fechas a 24 h o más; entrenador o admin general → todas
  las futuras con motivo. Lo pagado vuelve al 100%. La serie queda inactiva.
- **Cambios del entrenador (E23)**, por triggers en `trainer_slots` y `trainer_slot_sports`, solo sobre fechas
  **sin pagar** de clases fijas a más de 24 h:
  - tarifa / comisión → precio vigente; lugar → el nuevo, si nadie pagó esa clase;
  - horario → la fecha conserva su posición dentro de la franja (18–21 → 19–22: 18:00 pasa a 19:00), creando o
    sumándose a la clase de ese horario;
  - si ya no entra (franja más corta, borrada, sin ese deporte, se pisa, bloqueo, llena, < 24 h) → se cancela sola.
  - Lo pagado no cambia nunca. Cada cambio queda en `class_booking_changes` (lo que el cliente conocía y lo nuevo)
    y `cron-notify-price-changes` manda un email agrupado por cliente a los 5 minutos sin cambios.

### Etapa 4: dinero, avisos y estadísticas

- **Ganancia del entrenador** = su tarifa (`base_price`), sin la comisión. Se reconoce cuando la clase pagada
  **termina**: `complete_past_classes` (pg_cron cada 5 min) la pasa a COMPLETED y el trigger acredita en
  `trainer_ledger` (`CLASS_CREDIT`, con la comisión registrada aparte). La comisión la ve solo el admin general.
- **Pagos a pedido** (igual que los complejos): el entrenador solicita todo lo disponible u otro monto (una
  solicitud pendiente a la vez) desde **Billetera**; el admin general la paga (número de transferencia o
  comprobante en `settlement-receipts/trainers/<id>/`) o la rechaza con motivo. También puede pagar sin solicitud
  (no toca lo ya solicitado). Funciones: `request_trainer_payout`, `pay_trainer`, `reject_trainer_payout`,
  `trainer_wallet`, `admin_trainer_balances`, `admin_trainer_payout_requests`, `admin_trainer_payments`.
- **Balances**: "jugado" y "comisión" suman canchas + clases; tarjetas nuevas "Pagado a entrenadores" y
  "Pendiente de pagar a entrenadores". `recaudado = billeteras + gastado` sigue cuadrando (057 verificado).
  Créditos → Solicitudes de pago tiene **Complejos / Entrenadores**.
- **Avisos in-app** (`notifications.trainer_id`, `trainer_only`): el entrenador ve los suyos; el admin general
  todos menos los `trainer_only`; el admin de sede ninguno. Tipos: `TRAINER_PUBLISHED` (admin), `CLASS_BOOKED`,
  `CLASS_CANCELLED` (indica quién), `CLASS_AUTO_CANCELLED` (entrenador + admin), `CLASS_REMINDER` (solo
  entrenador), `TRAINER_PAYOUT_REQUESTED` (admin), `TRAINER_PAYOUT_PAID` / `_REJECTED` (solo entrenador),
  `COMMISSION_EARNED` de clases (admin). Lo que pasa en una misma operación se agrupa en un solo aviso
  (ej. cancelar una clase fija entera).
- **Recordatorios** ~2 h antes (`claim_class_reminders` desde `cron-send-reminders`, idempotente): email al
  alumno con clase pagada; email + aviso al entrenador una vez por clase.
- **Estadísticas** (`get_trainer_stats`): admin general en Estadísticas → Entrenadores (con comisión y por
  entrenador); el entrenador en su panel (sin comisión). Actividad por día de inicio; dinero por día de fin,
  pagado y terminado. Reservas = Realizadas + Completadas + Canceladas (las pagadas). `my_booking_stats` suma
  `classes` para el cliente.

### Cambio (migración 070): duración y cupo los define el entrenador

- Reemplaza E11 y E13. En **Deportes** el admin general solo decide si el deporte **admite clases**.
- Cada entrenador elige, por cada deporte que enseña, las **duraciones** que ofrece (1 a 8 h, al menos una) y el
  **cupo** de alumnos (1 = individual; 2 a 50 = grupal), en "Mi perfil de entrenador" (`trainer_sports.durations`,
  `trainer_sports.max_students`). El admin general también puede cambiarlo desde Entrenadores → detalle → Deportes
  (`admin_set_trainer_sports`).
- Pasar un deporte a grupal exige la tarifa grupal en las franjas donde se da. No se puede quitar un deporte que
  está en una franja.
- Las clases ya reservadas conservan la duración y el cupo con los que se crearon.

### Cambio (migración 071): el admin general también edita lo del entrenador

- Desde Entrenadores → detalle, el admin general puede: **editar foto, nombre, apellido, teléfono, descripción
  corta y experiencia** ("Editar datos", `admin_set_trainer_profile`), **publicar u ocultar** el perfil
  (`admin_set_trainer_published`) y cambiar sus deportes (070). El DNI y el email no se tocan desde ahí.
- Publicar desde el admin exige lo mismo que cuando lo hace el entrenador (deporte, franja, tarifa grupal donde
  corresponda) y no se puede publicar a un suspendido (primero se reactiva).
- La foto se sube a la carpeta del entrenador (`avatars/<id>/`); el admin general tiene permiso de subida en ese bucket.
- El entrenador sigue pudiendo hacer todo esto él mismo (nombre, DNI y email los corrige el admin).

### Cambio (migración 072): duración y cupo se definen en cada franja

- Reemplaza lo de la 070 (por deporte). En cada **franja** de Disponibilidad, el entrenador elige **cuántas horas
  dura la clase** (una sola opción desde la 078; no más larga que la franja) y **cuántos alumnos
  permite** (1 = individual; 2 a 50 = grupal). Vale para todos los deportes de esa franja.
- La **tarifa grupal** se pide solo si la franja es grupal; en una franja individual no existe.
- El perfil del entrenador vuelve a tener solo la lista de deportes. El admin general la puede cambiar desde el detalle.
- Cambiar la duración o el cupo de una franja aplica a las fechas sin pagar de clases fijas (una fecha cuya duración
  la franja ya no ofrece se cancela sola). Las clases ya reservadas conservan su duración y su cupo.

### Cambio (migración 074): duraciones en minutos, de a media hora

- Reemplaza lo de horas de la 072. La duración de una clase se guarda en **minutos**: 30 min, 1 h, 1 h y media,
  2 h, 2 h y media … hasta 6 h (`trainer_classes.minutes`, `recurring_classes.minutes`, `trainer_slots.duration_minutes`).
  El entrenador elige **una sola** por franja (migración 078); no puede ser más larga que la franja.
- Las franjas empiezan y terminan en punto o y media (:00 / :30). Los inicios de clase se ofrecen cada 30 min dentro de la franja.
- Precio de una clase = tarifa por hora × minutos / 60, redondeado: `base = round(tarifa × minutos / 60)`,
  `comisión = round(base × % / 100)`. (Corrige la línea "× horas" de Etapa 2.)
- Las clases ya reservadas se convirtieron (1 h → 60 min, 2 h → 120 min) sin cambiar precio ni horario.
- Textos: `durationLabel(min)` en `lib/trainers.ts` y `fmt_duration` en la base.

### Cambio (migración 076): el entrenador escribe a sus alumnos por WhatsApp

- Reemplaza los mensajes guardados en la app (075: tabla, pantalla `/mensajes`, email). Spec `.kiro/specs/alumnos-mensajes`.
- **Alumno** = al menos una clase de ese entrenador pagada, no cancelada y ya terminada. En Entrenador → **Alumnos**
  (`trainer_students`) ve nombre, foto, **teléfono**, clases completadas y última clase. Nunca DNI ni email.
  El teléfono del alumno lo ve solo su entrenador (y el admin general, como siempre); el admin de sede no.
- El botón **WhatsApp** abre `wa.me` con el chat del alumno y el texto escrito (opcional, hasta 500 caracteres,
  `lib/whatsapp.ts`). Lo envía el entrenador desde su propio WhatsApp: **la app no envía ni guarda nada**, no hay
  aviso dentro de la app ni email, y **no tiene costo**. En Argentina se agrega el `9` después del `54` si falta.
- No hay "mensaje a todos" (cada link abre un solo chat). Si algún día se quiere enviar desde la app, hay que usar
  la API oficial de WhatsApp Business (Meta cobra por mensaje iniciado por la empresa y exige plantillas aprobadas).

### Lugar de la franja: complejo registrado u otro lugar

- Al crear o editar una franja (Disponibilidad), el entrenador elige **dónde da la clase** en un buscador con los
  complejos activos registrados, o **"Otro lugar"** para escribirlo a mano (hasta 200 caracteres).
- La franja queda **vinculada al complejo** (`trainer_slots.venue_id`, migración 077). El texto del lugar
  (`location`, `Nombre — dirección, localidad`) lo arma la base y **se actualiza solo** si el complejo cambia de
  nombre, dirección o localidad; las fechas sin pagar de clases fijas toman el lugar nuevo (E23). Las clases ya
  pagadas conservan el lugar con el que se reservaron.
- Solo se puede elegir un complejo **activo**. Si un complejo ya elegido se desactiva, la franja lo conserva; si se
  borra, la franja queda con el último texto como "Otro lugar".
- El complejo no tiene que aprobar nada ni se entera.

### Cambio (migración 078): una sola duración por franja

- Reemplaza "varias por franja" (072/074). En Disponibilidad la duración se elige con opciones de selección única
  (30 min a 6 h, de a media hora, sin pasar el largo de la franja). Todas las clases de esa franja duran lo mismo.
- La base lo exige (trigger `trainer_slot_single_duration`) al crear una franja o al cambiar su duración.
- Las franjas viejas con varias duraciones se conservan hasta que el entrenador las edite: al abrirlas no queda
  ninguna marcada y tiene que elegir una. Las fechas sin pagar de clases fijas con la duración que deja de
  ofrecerse se cancelan solas (E23), como cualquier cambio de duración.

## Escuelas de fútbol (spec `.kiro/specs/escuela-futbol`) — Etapa 1: escuela y estructura

- La crea **solo el admin general** (Panel → Escuelas). Define deporte, **% de comisión** (10 por defecto, solo él lo
  edita) y si la **primera cuota** es de mes completo o proporcional.
- **Sin rol nuevo:** ser **administrador** o **profesor** de una escuela es pertenecer a ella (`school_members`). Una
  persona puede estar en varias escuelas y además ser cliente y entrenador. Quien pertenece a alguna ve "Mi escuela"
  (panel `/dashboard/school`) y "Escuelas donde trabajo" en la vista de cliente.
- **Miembros por DNI con invitación que hay que aceptar** (Escuelas donde trabajo). Si el DNI no tiene cuenta, se carga también el
  email y se le manda la invitación (cron `cron-school-invitations`); al registrarse con ese DNI la ve y la acepta. La
  escuela nunca queda sin administradores.
- La escuela arma **divisiones** (nombre, edades informativas, lugar = complejo registrado vinculado u otro lugar, cuota
  mensual, cupo, grupo de WhatsApp), **horarios semanales** (en punto o y media, sin pisarse en la división),
  **profesores** (lista pública; con o sin usuario) y **preguntas propias** (hasta 10).
- El padre paga **cuota + comisión** (redondeada al peso); la escuela recibe la cuota entera.
- **Publicar** exige una división activa con horario y un administrador; si deja de cumplirse, vuelve a borrador.
  Suspender es solo del admin general (con motivo); reactivar vuelve a borrador.
- Vista de cliente: `/escuelas` (publicadas) y `/escuelas/[id]` (divisiones, horarios, lugar con modal del complejo,
  cuota, profes). La postulación y el pago llegan en la Etapa 2. El admin de sede no ve nada de escuelas.

### Escuelas — Etapa 2: alumnos, postulación y primera cuota (migraciones 087/088)

- El **adulto responsable** carga a sus hijos en **Mis hijos** (nombre, fecha de nacimiento, DNI, contacto de
  emergencia). Un alumno tiene **de 0 a 18 años** (migración 093: no se guarda ni se postula a alguien de 19 o más).
  Un DNI de alumno existe **una sola vez** en la app. Los datos los ve solo la escuela donde lo postula.
- **Postular** (perfil de la escuela): elige hijo, división y responde las preguntas. Se **retienen** los créditos del
  **mes completo** (cuota + comisión) de la división propuesta (`SCHOOL_HOLD`). Sin saldo no se postula.
  Con lugar queda **Esperando aprobación**; división llena, **lista de espera** (orden de llegada). Las postulaciones
  no ocupan cupo: solo los alumnos activos.
- La escuela (administradores) **aprueba eligiendo la división** o **rechaza** (motivo opcional). Rechazar o que el padre
  **retire** la postulación devuelve el **100%** (`SCHOOL_HOLD_REFUND`).
- **Aprobar** cobra la **primera cuota del mes actual** con lo retenido: mes completo o proporcional
  (`round(cuota × días que faltan / días del mes)`, según la escuela). Lo que sobra vuelve en el momento; si la división
  es más cara, la diferencia sale del saldo (`SCHOOL_FEE_PAYMENT`) y si no alcanza **no se aprueba** y se le avisa al
  padre por email. A la escuela se le acredita la **cuota entera apenas se paga** (`school_ledger`, comisión aparte).
- **Baja** (padre o escuela): sin devolución. **Cambio de división**: con lugar; desde el mes siguiente paga la cuota
  nueva. Una división con alumnos no se borra (se desactiva) y su cupo no baja de los activos.
- Grupos de WhatsApp (general y de la división): los ve el padre con el alumno **activo**, aunque no esté al día.
- Emails (cola `school_email_queue`, cron `cron-school-invitations`): postulación nueva (a los administradores),
  aprobada, rechazada y "te faltan créditos" (al padre).
- **Avisos in-app de la escuela** (migraciones 094/095): cada postulación nueva (o en lista de espera) crea una
  notificación `SCHOOL_APPLICATION` (`notifications.school_id`, `school_only`). La ven **los administradores de esa
  escuela** (no los profesores, no el admin general), con campana y "Notificaciones" en el panel. "Mi escuela" y la
  pestaña "Postulaciones" muestran **cuántas postulaciones nuevas hay** (esperando aprobación o en lista de espera, que
  llegaron después de la última vez que ese administrador abrió la pestaña; `my_schools().pendingApplications`). Al abrir
  "Postulaciones" el número desaparece y sus avisos quedan leídos (`mark_school_applications_seen`, migración 096).
- Balances: los movimientos de escuela cuentan como **gastado** y la cuota acreditada como **jugado** (y su comisión);
  `recaudado = billeteras + gastado` sigue cuadrando. "Pendiente de pagar a escuelas" queda en `pending_to_schools`.

### Escuelas — Etapa 3: cuotas mensuales (migración 089)

- `school_fees_daily()` (pg_cron cada hora, idempotente; cuenta "hoy" en hora AR):
  - **día 1**: genera la cuota del mes de cada alumno activo con la **cuota vigente de su división** y la **comisión
    vigente** de la escuela (cuota + comisión), vence el **10**. Quien se aprobó en el mes ya tiene la suya.
  - **del 1 al 10**: **cobro automático** si el padre lo activó (solo si le alcanza el saldo; si no, se reintenta).
  - **2 días antes de vencer**: recordatorio (una vez).
  - **desde el 11**: sin pagar queda **vencida**. El alumno sigue, marcado **"No está al día"**; se puede pagar igual.
- **Pago manual** (`school_pay_fee`): solo el adulto responsable, con `expected_total`. Sin devolución (se avisa).
- Al pagarse (manual o automático) se acredita la cuota a la escuela en el momento (`school_ledger`).
- Baja: las cuotas **sin pagar** se anulan; las **vencidas** quedan registradas.
- Avisos: email de cuota nueva, por vencer, vencida y cobrada automáticamente. En la app: **cartel** en Mis hijos y
  **punto azul** en "Mis hijos" del menú (y en el botón del menú del celular) mientras haya cuotas por pagar o vencidas.
### Escuelas — Etapa 4: seguimiento (migración 090)
- **Clases**: salen de los horarios de cada división. Se abren al tomar asistencia o cargar actividad
  (`school_ensure_class`). Pantalla Clases del panel: calendario por semana y división (`school_calendar`).
- **Alumnos de una clase = los que estaban en la división ESE día** (migración 098, `school_enrollment_stints`): desde
  el día de la aprobación, hasta el día de la baja; un cambio de división vale desde ese día. Un alumno nuevo no
  aparece en clases que ya pasaron y no se le carga asistencia de antes de inscribirse. Las asistencias viejas
  cargadas fuera de esas fechas no se borran: no se muestran ni se cuentan.
- **Asistencia** (`school_mark_attendance`): la toman los miembros de la escuela (administradores y profesores).
  Presente / ausente / justificado. Se puede **corregir sin límite**, nunca para una fecha futura.
- **Actividad de la clase** (`school_save_activity`) y **observaciones del alumno** (`school_save_observation`):
  son **internas**; quien la escribe puede **compartirla** con el padre. Al compartirla se le manda email una sola vez (editarla no reenvía).
- **Suspender una clase** (`school_suspend_class`): solo los administradores, con motivo. No se puede si ya se tomó
  asistencia. Se avisa por email a los padres de la división.
- El padre ve en **Mis hijos → Ver seguimiento** (`my_school_feed`) la asistencia, lo compartido y las clases
  suspendidas. Lo nuevo prende el **punto azul** del menú y el de **cada "Ver seguimiento"** (por inscripción, migración 106: `school_enrollment_seen`, `school_enrollment_news`) hasta que ese seguimiento se abre (`mark_school_feed_seen(p_enrollment)`). El punto del menú suma el de todos los hijos.
- Seguimiento del alumno en el panel (`school_student_tracking`): asistencia, porcentaje y observaciones (todas).
### Escuelas — Etapa 5: dinero de la escuela y estadísticas (migraciones 091 y 092)
- **Saldo de la escuela** = cuotas cobradas (la cuota entera, sin comisión) − pagos recibidos.
  **Disponible** = saldo − lo ya solicitado.
- **Pagos a pedido**, igual que complejos y entrenadores: un **administrador de la escuela** (no el profesor) solicita
  todo lo disponible u otro monto desde **Mi escuela → Billetera** (`request_school_payout`), una solicitud pendiente
  a la vez. El admin general la paga (`pay_school`, número de transferencia y/o comprobante en
  `settlement-receipts/schools/<id>/`) o la rechaza con motivo (`reject_school_payout`). También puede pagar sin
  solicitud, hasta lo disponible. Pantalla: **Créditos → Solicitudes de pago → Escuelas**.
- Avisos: `SCHOOL_PAYOUT_REQUESTED` in-app al admin general; **email** a los administradores de la escuela cuando se
  paga o se rechaza (la escuela no tiene centro de notificaciones).
- **Balances**: "Pagado a escuelas" y "Pendiente de pagar a escuelas" (`paid_to_schools`, `pending_to_schools`);
  la verificación 057 los incluye y `recaudado = billeteras + gastado` sigue cuadrando. Lo retenido por
  postulaciones figura en "Pagado en turnos por jugar". El Historial global suma los pagos a escuelas
  (`SCHOOL_SETTLEMENT`).
- **Estadísticas** (`get_school_stats`): la escuela (sus administradores; el profesor no) en **Mi escuela →
  Estadísticas**; el admin general en **Estadísticas → Escuelas** (todas, con comisión y por escuela).
  Alumnos activos, lista de espera, al día / no al día y cuotas: foto de hoy. Ingresos por **día de pago** (hora AR),
  asistencia por fecha de clase (las suspendidas no cuentan), altas y bajas del período.
- **Listado de alumnos** del admin general (`admin_school_students`): escuela, división, activo / baja y si está al
  día; busca por nombre o DNI del alumno. "No está al día" = tiene alguna cuota vencida.

## Invitaciones a reservas (spec `.kiro/specs/invitaciones-reserva`)

- El **titular** de una reserva de cancha puede invitar a otros jugadores desde el detalle (`/bookings/[id]`). Solo
  se puede invitar en reservas **únicas** (sin turno fijo), `CONFIRMED` + `PAID` y cuyo turno **todavía no empezó**.
  Una reserva pendiente de pago no permite invitar, aceptar ni ver o generar el link ("Pagá la reserva para poder
  invitar jugadores"). **Invita solo el titular**: ni el admin de sede ni el admin general.
- **El pago y la cancelación no cambian**: paga y cancela solo el titular, con las reglas de siempre. Los invitados no
  pagan nada y no ven precios.
- **Dos caminos de invitación**:
  - **Por email**: solo se invita a quien **ya tiene cuenta** en SportBooking. El titular escribe el email y la
    búsqueda es **exacta** (nunca un listado de usuarios). Si el email no tiene cuenta, se rechaza con "Esa persona
    no está registrada en SportBooking. Compartile el link por WhatsApp para que se registre" (IV016). Para quien
    no está registrado, el único camino es el link `/invitacion/<token>`. El titular **puede saber si un email
    tiene cuenta**; está mitigado: solo ocurre sobre su reserva pagada y sin empezar, y no se muestra nombre ni
    ningún otro dato de la persona.
  - **Por link**: un link único **por reserva**, reutilizable, `/invitacion/<token>` (token de 64 caracteres
    hexadecimales, 256 bits). El titular lo **regenera** cuando quiera (el anterior deja de servir) y lo comparte por
    WhatsApp. **Sin sesión no se ve nada**: solo se ofrece iniciar sesión o registrarse y se vuelve a la misma
    página. Un token inexistente, regenerado, de una reserva cancelada o ya empezada muestra el mismo mensaje:
    "Este link ya no está disponible".
- **Límite**: 50 invitaciones no revocadas por reserva (pendientes, aceptadas, rechazadas, que salieron; de email o de link).
- **Cupo** (`facilities.capacity`): el **titular cuenta como un lugar** y **solo ocupa lugar quien acepta**. Se puede
  invitar a más personas que el cupo. Si no quedan lugares, aceptar da "No quedan lugares disponibles". Lo garantiza un
  **trigger** en la base con la **reserva bloqueada** (dos aceptaciones simultáneas del último lugar: gana una).
  `capacity` nula = sin límite.
- **Estados**: pendiente, aceptada, rechazada, salió, revocada y **vencida** (esta es **derivada**: una pendiente cuyo
  turno ya empezó; no se guarda). Las aceptadas de un turno que ya empezó se conservan como historial, en solo lectura.
- **Quien sale no vuelve solo**: una persona que aceptó y salió queda en *Salió* y no puede volver a aceptar ni desde
  la app ni desde el link ("Pedile al organizador que te invite de nuevo"). El **titular la reinvita** y vuelve a
  pendiente. Quien rechazó sí puede aceptar de nuevo mientras el turno no haya empezado y la invitación no esté revocada.
- **Revocación**: el titular revoca pendientes y aceptadas antes del inicio. Al **cancelar la reserva por cualquier
  camino** (cliente, administrador, cron), un **trigger** revoca todas las invitaciones activas en la misma
  transacción con motivo "reserva cancelada" e invalida el link. Los invitados la ven como **"Reserva cancelada"**
  en su pestaña Invitaciones y se enciende su **punto azul**; ese es el aviso.
- **Visibilidad** (todo por RPC `security definer`, sin ampliar el RLS de `bookings`):
  - Los **aceptados** ven **nombre y apellido** del titular y de los demás aceptados, y la reserva en solo lectura.
    Con la invitación pendiente, rechazada, salida, revocada o vencida ven solo organizador, fecha, hora y cancha.
  - El **titular** ve todas las invitaciones con email o nombre y estado, y los lugares ocupados sobre el cupo.
  - El **complejo** (VENUE_ADMIN de esa sede) y el **ADMIN** ven en el detalle del panel **solo los nombres de los
    aceptados**; un admin de otra sede recibe una lista vacía. **Nunca** DNI, teléfono ni email de los invitados.
- **Sin emails, sin recordatorios y sin `notifications`**: el único aviso es el **punto azul** (sin número) en
  "Mis reservas" del menú y del drawer (`lib/navigation.ts`). Se apaga al abrir la pestaña Invitaciones
  (`booking_invitations_seen`, columna `notified_at`). Las acciones del propio usuario (aceptar, rechazar, salir) no
  lo encienden, y el titular no recibe avisos al abrir su reserva.
- **Plazo**: se decide con la **hora del servidor** (`now()`), nunca con el navegador: se invita y se acepta solo hasta
  el inicio del turno ("El turno ya empezó"). Las fechas se muestran en hora AR con `lib/datetime.ts`.
- **Superposición**: si el invitado ya tiene otra reserva `CONFIRMED` o invitación aceptada a esa hora, se muestra
  "Ya tenés otro turno a esa hora". Es solo un aviso y **no bloquea** aceptar.
- **Baja de cuenta**: al anonimizar una cuenta (`anonymize_account`) un trigger **borra sus invitaciones** (como
  invitada y por su email) y **libera sus lugares**.
- **Migración 114** (`supabase/migrations/114_booking_invitations.sql`): tablas con RLS cerrado (sin políticas para
  `anon` ni `authenticated`; nada se escribe directo) y `anon` sin permiso de ejecución en las RPC.
- **Migración 115**: `invite_booking_by_email` solo acepta emails con cuenta; si no hay cuenta, rechaza con el error
  IV016 ("Esa persona no está registrada en SportBooking. Compartile el link por WhatsApp para que se registre").
- **Migración 116**: `invitation_payload` suma datos públicos de la cancha. Lo que ve el invitado (en el detalle y en
  `/invitacion/<token>`): **cancha, complejo, deporte, foto de la cancha, fecha, hora, organizador (solo iniciales,
  nunca foto de perfil), lugares libres y barra de cupo (capacidad y ocupados)**. **Nunca** ve precio, pago, emails
  ni ids de usuarios.
- **RPC** (16): `booking_invitations_owner`, `invite_booking_by_email`, `get_booking_invite_link`,
  `regenerate_booking_invite_link`, `revoke_booking_invitation`, `my_booking_invitations`,
  `booking_invitation_detail`, `accept_booking_invitation`, `decline_booking_invitation`,
  `leave_booking_invitation`, `booking_invitation_by_token`, `accept_invitation_by_token`,
  `decline_invitation_by_token`, `my_booking_invitations_unseen`, `mark_booking_invitations_seen`,
  `admin_booking_guests`.
- **Pantallas**: sección de invitaciones en `/bookings/[id]` (titular), pestaña **Invitaciones** en `/bookings`,
  `/bookings/invitaciones/[id]` (detalle para el invitado), `/invitacion/[token]` (link) y tarjeta **"Jugadores
  confirmados"** en el detalle de la reserva del panel.
- **Términos**: `/terminos` no menciona invitaciones; queda como supuesto a confirmar con el área legal.
