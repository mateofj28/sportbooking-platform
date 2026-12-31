# Requirements Document

## Introduction

Esta funcionalidad permite que el titular de una reserva única de cancha invite a otros jugadores desde el detalle de su reserva (`/bookings/[id]`). Hay dos caminos de invitación: por email, solo para personas que ya están registradas en SportBooking, y por link compartible (`/invitacion/<token>`), pensado para WhatsApp. Quien no está registrado solo puede sumarse por el link: se registra desde ahí y acepta.

El pago y la cancelación de la reserva no cambian: paga y cancela solo el titular. Los invitados no pagan nada y no ven precios. Aceptar una invitación ocupa un lugar de la cancha; el titular cuenta como un lugar. Se puede invitar a más personas que la capacidad de la cancha, pero solo ocupan lugar quienes aceptan.

Todo el acceso a datos pasa por funciones RPC `security definer` que devuelven solo lo necesario. No se amplía el RLS de `bookings`, las tablas nuevas tienen RLS cerrado y nada se escribe directo en tablas. La migración correspondiente es la 114. Los textos van en español rioplatense con voseo.

## Supuestos y decisiones

- **Link por reserva, reutilizable.** Cada reserva tiene como máximo un link activo con un token aleatorio e impredecible de al menos 128 bits. Es reutilizable hasta completar el cupo, hasta que empiece el turno o hasta que el titular lo regenere o la reserva se cancele. Se eligió por ser lo más simple: un solo link para compartir en un grupo de WhatsApp. El riesgo de que alguien reenvíe el link se acota con el cupo, con la visibilidad solo de nombres y con la posibilidad de que el titular regenere el link y revoque invitados.
- **Límite de invitaciones:** 50 por reserva (cuentan todas las filas no revocadas, pendientes o aceptadas, de email o de link).
- **Reservas elegibles:** solo reservas únicas (`recurring_booking_id IS NULL`), con `status = CONFIRMED` y `payment_status = PAID`, cuyo turno todavía no empezó. Una reserva pendiente de pago no permite invitar, aceptar ni ver o generar el link. Por eso no existen invitaciones en reservas impagas y la cancelación automática por falta de pago no tiene que tocar invitaciones.
- **Cancelación:** cuando una reserva pagada se cancela por cualquier camino (cliente, administrador u otro), las invitaciones activas pasan a REVOCADA con motivo "reserva cancelada". Esa es la forma de avisar a los invitados: ven "Reserva cancelada" en su Pestaña_Invitaciones y se enciende el Punto_Azul.
- **Email solo para usuarios registrados (cambio de decisión).** Invitar por email solo es posible si el email pertenece a una cuenta existente. Si no tiene cuenta, se rechaza con "Esa persona no está registrada en SportBooking. Compartile el link por WhatsApp para que se registre" y no se guarda nada. Por eso ya no existen invitaciones pendientes para emails sin cuenta ni se vinculan al registrarse. La coincidencia por email al consultar se mantiene solo para reclamar la fila si cambia el usuario.
- **Privacidad aceptada del email:** el rechazo revela al Titular si un email tiene cuenta. Se acepta porque solo puede probar emails sobre una reserva propia, pagada y sin empezar, con el límite de 50 invitaciones por reserva, y porque la respuesta no incluye nombre ni otros datos de la cuenta.
- **Quien sale no vuelve solo:** una persona con Invitación en estado SALIÓ no puede volver a aceptar por su cuenta, ni desde la app ni desde el link. El Titular tiene que reinvitarla.
- **Privacidad de la baja de cuenta:** el trigger que borra las Invitaciones de una cuenta al anonimizarla (`anonymize_account`) se mantiene.
- **Link sin sesión:** quien abre el link sin sesión no ve datos de la reserva ni el estado del link. Primero inicia sesión o se registra.
- **Términos y condiciones:** hoy `/terminos` no menciona invitaciones. Se asume que no necesita cambios porque no se agregan cobros ni tratamiento de datos nuevos más allá del nombre visible a otros aceptados. Esto queda como supuesto a confirmar con el área legal.
- **Reserva completada:** las invitaciones aceptadas se conservan como historial y quedan en solo lectura; las pendientes pasan a estado vencida al empezar el turno.
- **Otra reserva a la misma hora:** el aviso es solo informativo y no bloquea aceptar.
- **Sin emails automáticos ni recordatorios** (Resend limitado) y sin centro de notificaciones nuevo.

## Glossary

- **Sistema_Invitaciones**: conjunto de funciones de base de datos (RPC), tablas y pantallas que implementan esta funcionalidad.
- **Titular**: usuario dueño de la reserva (`bookings.user_id`).
- **Usuario_Registrado**: persona con cuenta en SportBooking, es decir, con un perfil en `profiles` cuyo email coincide con el email ingresado.
- **Invitado**: usuario que recibió una invitación a una reserva, por email (solo si es Usuario_Registrado) o por link.
- **Reserva_Elegible**: reserva única (sin `recurring_booking_id`), con `status = CONFIRMED`, `payment_status = PAID` y `start_datetime` posterior a la hora del servidor.
- **Invitación**: registro que vincula una reserva con un email o un usuario, con un estado.
- **Estado_Invitación**: uno de PENDIENTE, ACEPTADA, RECHAZADA, SALIÓ (el invitado aceptó y luego salió), REVOCADA y VENCIDA.
- **Link_Invitación**: URL `/invitacion/<token>` asociada a una reserva.
- **Token**: cadena aleatoria impredecible de al menos 128 bits que identifica el Link_Invitación.
- **Cupo**: `facilities.capacity` de la cancha de la reserva. Si la capacidad es nula, no hay límite de cupo.
- **Lugar_Ocupado**: lugar que cuenta contra el Cupo. Lo ocupan el Titular y cada Invitado con invitación ACEPTADA.
- **Datos_Mínimos**: únicos datos de la reserva que devuelven las RPC de invitación: cancha, complejo, fecha, hora, nombre del organizador, lugares libres, foto de la cancha (`facilities.image_url`), deporte (`sports.name`), capacidad (`facilities.capacity`) y lugares ocupados (1 + aceptados). Nunca precio, pago, emails ni ids de usuarios.
- **Hora_Servidor**: instante devuelto por la hora del servidor de base de datos (`now()`), no el reloj del navegador.
- **Panel**: sección `/dashboard` de gestión para ADMIN y VENUE_ADMIN.
- **Pestaña_Invitaciones**: pestaña "Invitaciones" dentro de "Mis reservas" en la vista de cliente.
- **Equipo**: personas que desarrollan y mantienen SportBooking.
- **Punto_Azul**: indicador visual pequeño, sin número, que señala novedades sin revisar.

## Requirements

### Requirement 1: Invitar por email

**User Story:** Como titular de una reserva única, quiero invitar jugadores por email, para que se enteren del turno y puedan sumarse.

#### Acceptance Criteria

1. WHEN el Titular envía el email de un Usuario_Registrado para una Reserva_Elegible, THE Sistema_Invitaciones SHALL crear una Invitación en estado PENDIENTE asociada a ese usuario y a ese email normalizado (sin espacios y en minúsculas).
2. WHEN se crea la Invitación por email, THE Sistema_Invitaciones SHALL mostrarla en la Pestaña_Invitaciones de ese usuario.
3. IF el email no coincide con ningún Usuario_Registrado, THEN THE Sistema_Invitaciones SHALL rechazar la solicitud con el mensaje "Esa persona no está registrada en SportBooking. Compartile el link por WhatsApp para que se registre" y no crear ninguna Invitación.
4. THE Sistema_Invitaciones SHALL ofrecer a las personas no registradas un único camino de invitación, el Link_Invitación, y no conservar ni vincular al registrarse invitaciones por email de personas sin cuenta.
5. IF el email ingresado tiene un formato inválido, THEN THE Sistema_Invitaciones SHALL rechazar la solicitud con el mensaje "Ingresá un email válido".
6. IF el email pertenece al propio Titular, THEN THE Sistema_Invitaciones SHALL rechazar la solicitud con el mensaje "No podés invitarte a vos mismo".
7. IF el email ya tiene una Invitación PENDIENTE o ACEPTADA en la misma reserva, THEN THE Sistema_Invitaciones SHALL rechazar la solicitud con el mensaje "Esa persona ya está invitada".
8. WHEN el Titular invita por email un email cuya invitación anterior en la misma reserva está RECHAZADA, SALIÓ o REVOCADA, THE Sistema_Invitaciones SHALL reactivar esa Invitación como PENDIENTE sin crear una fila duplicada.
9. THE Sistema_Invitaciones SHALL buscar usuarios únicamente por coincidencia exacta de email, sin devolver listados de usuarios, y la única información sobre la cuenta que puede conocer el Titular es si el email está registrado, sin nombre ni otros datos.
10. IF el Titular intenta invitar por email a una reserva con `payment_status = PENDING`, THEN THE Sistema_Invitaciones SHALL rechazar la solicitud con el mensaje "Pagá la reserva para poder invitar jugadores".

### Requirement 2: Link compartible

**User Story:** Como titular, quiero compartir un link por WhatsApp, para invitar a varias personas sin escribir sus emails.

#### Acceptance Criteria

1. WHEN el Titular solicita el link de una Reserva_Elegible, THE Sistema_Invitaciones SHALL devolver el Link_Invitación activo de la reserva, y crearlo con un Token aleatorio de al menos 128 bits si todavía no existe.
2. THE Sistema_Invitaciones SHALL mantener como máximo un Link_Invitación activo por reserva.
3. WHEN el Titular regenera el link, THE Sistema_Invitaciones SHALL invalidar el Token anterior y emitir un Token nuevo.
4. WHEN el Titular abre "Compartir por WhatsApp", THE Sistema_Invitaciones SHALL abrir `wa.me` con un texto en voseo que incluye el nombre de la cancha, la fecha, la hora en hora de Argentina y el Link_Invitación.
5. THE Sistema_Invitaciones SHALL guardar el Token de modo que no pueda deducirse del identificador de la reserva ni de otro dato público.
6. WHEN el Titular solicita el link de una reserva que no es suya, THE Sistema_Invitaciones SHALL rechazar la solicitud con el mensaje "No tenés permiso para invitar a esta reserva".
7. IF el Titular solicita u obtiene el link de una reserva con `payment_status = PENDING`, THEN THE Sistema_Invitaciones SHALL rechazar la solicitud con el mensaje "Pagá la reserva para poder invitar jugadores".

### Requirement 3: Aceptar desde el link

**User Story:** Como persona que recibe un link, quiero abrirlo, iniciar sesión o registrarme y aceptar o rechazar, para sumarme al turno.

#### Acceptance Criteria

1. WHEN un usuario sin sesión abre `/invitacion/<token>`, THE Sistema_Invitaciones SHALL ofrecer solo iniciar sesión o registrarse, sin mostrar datos de la reserva ni el estado del link, y volver a la misma página al terminar.
2. WHEN un usuario con sesión abre un Link_Invitación válido, THE Sistema_Invitaciones SHALL mostrar los Datos_Mínimos (cancha, complejo, fecha, hora, nombre del organizador, lugares libres, foto de la cancha, deporte, capacidad y lugares ocupados), con las acciones "Aceptar" y "Rechazar".
3. WHEN el usuario acepta desde el link, THE Sistema_Invitaciones SHALL crear o actualizar su Invitación en estado ACEPTADA, si hay Cupo disponible.
4. WHEN el usuario rechaza desde el link, THE Sistema_Invitaciones SHALL crear o actualizar su Invitación en estado RECHAZADA.
5. IF el Titular abre su propio Link_Invitación, THEN THE Sistema_Invitaciones SHALL mostrar la reserva con el mensaje "Esta es tu propia reserva" y sin acciones de aceptar.
6. IF el Token no existe, fue regenerado, la reserva fue cancelada o el turno ya empezó, THEN THE Sistema_Invitaciones SHALL mostrar el mensaje "Este link ya no está disponible" sin revelar datos de la reserva.
7. THE Sistema_Invitaciones SHALL responder con el mismo mensaje del criterio 6 para un Token inexistente que para un Token vencido o revocado.
8. WHEN el usuario ya tiene una Invitación en estado ACEPTADA por ese link, THE Sistema_Invitaciones SHALL mostrar su estado actual y la opción de salir en lugar de volver a aceptar.
9. WHEN un usuario con Invitación en estado SALIÓ abre el Link_Invitación, THE Sistema_Invitaciones SHALL mostrar el estado "Saliste de este turno" y el texto "Pedile al organizador que te invite de nuevo", sin acción de aceptar.
10. IF un usuario con Invitación en estado SALIÓ intenta aceptar por el link o desde la app, THEN THE Sistema_Invitaciones SHALL rechazar la operación con el mensaje "Pedile al organizador que te invite de nuevo".
11. IF un usuario abre el Link_Invitación de una reserva con `payment_status = PENDING`, THEN THE Sistema_Invitaciones SHALL mostrar el mensaje "Este link ya no está disponible" sin revelar datos de la reserva.

### Requirement 4: Gestión del invitado

**User Story:** Como invitado registrado, quiero ver, aceptar, rechazar y salir de mis invitaciones en la app, para gestionar mi participación.

#### Acceptance Criteria

1. THE Sistema_Invitaciones SHALL mostrar en la Pestaña_Invitaciones las Invitaciones del usuario autenticado con su Estado_Invitación, incluidas las REVOCADAS por cancelación.
2. WHEN el Invitado acepta una Invitación PENDIENTE de una Reserva_Elegible con Cupo disponible, THE Sistema_Invitaciones SHALL cambiar su estado a ACEPTADA.
3. WHEN el Invitado rechaza una Invitación PENDIENTE, THE Sistema_Invitaciones SHALL cambiar su estado a RECHAZADA.
4. WHEN el Invitado sale de una Invitación ACEPTADA antes de que empiece el turno, THE Sistema_Invitaciones SHALL cambiar su estado a SALIÓ y liberar su Lugar_Ocupado.
5. IF el usuario intenta aceptar, rechazar o salir de una Invitación que no es suya, THEN THE Sistema_Invitaciones SHALL rechazar la operación con el mensaje "No encontramos esa invitación".
6. THE Sistema_Invitaciones SHALL mostrar al Invitado la reserva en solo lectura con cancha, complejo, fecha, hora, nombre del organizador y la lista de nombres de los aceptados, sin precio ni datos de pago.
7. WHEN el Invitado rechaza una Invitación, THE Sistema_Invitaciones SHALL permitirle aceptarla de nuevo mientras el turno no haya empezado y la Invitación no esté REVOCADA.
8. WHEN el Titular reinvita a una persona con Invitación en estado SALIÓ, THE Sistema_Invitaciones SHALL dejar la Invitación en PENDIENTE para que pueda aceptarla de nuevo.

### Requirement 5: Cupo

**User Story:** Como titular, quiero que el cupo se respete, para que no se sumen más jugadores de los que entran en la cancha.

#### Acceptance Criteria

1. THE Sistema_Invitaciones SHALL permitir crear Invitaciones por encima del Cupo.
2. THE Sistema_Invitaciones SHALL contar como Lugar_Ocupado al Titular y a cada Invitado con Invitación ACEPTADA.
3. IF el número de Lugar_Ocupado ya alcanza el Cupo, THEN THE Sistema_Invitaciones SHALL rechazar la aceptación con el mensaje "No quedan lugares disponibles".
4. WHEN dos Invitados aceptan al mismo tiempo el último lugar, THE Sistema_Invitaciones SHALL aceptar a uno solo, serializando las aceptaciones con la fila de la reserva bloqueada.
5. WHERE `facilities.capacity` es nulo, THE Sistema_Invitaciones SHALL aceptar sin límite de Cupo.
6. WHEN un Invitado sale o es revocado, THE Sistema_Invitaciones SHALL dejar ese lugar disponible para otra aceptación.
7. THE Sistema_Invitaciones SHALL garantizar el Cupo en la base de datos y no depender de validaciones del navegador.

### Requirement 6: Administración por el titular

**User Story:** Como titular, quiero ver y administrar mis invitaciones, para saber quién viene y quitar a quien ya no corresponda.

#### Acceptance Criteria

1. WHEN el Titular abre `/bookings/[id]` de una reserva única, THE Sistema_Invitaciones SHALL mostrar la lista completa de Invitaciones con email o nombre y Estado_Invitación, y la cantidad de Lugar_Ocupado sobre el Cupo.
2. WHEN el Titular revoca una Invitación PENDIENTE o ACEPTADA antes del inicio del turno, THE Sistema_Invitaciones SHALL cambiar su estado a REVOCADA.
3. IF el Titular intenta crear una Invitación cuando la reserva ya tiene 50 Invitaciones no revocadas, THEN THE Sistema_Invitaciones SHALL rechazar la solicitud con el mensaje "Llegaste al máximo de 50 invitaciones por reserva".
4. THE Sistema_Invitaciones SHALL ofrecer las acciones de invitar solo al Titular y no al Invitado, a un VENUE_ADMIN ni a un ADMIN.
5. WHERE la reserva pertenece a un turno fijo, THE Sistema_Invitaciones SHALL ocultar las acciones de invitación.
6. IF el Titular intenta invitar a una reserva cancelada, completada o cuyo turno ya empezó, THEN THE Sistema_Invitaciones SHALL rechazar la solicitud con el mensaje "Ya no se puede invitar a esta reserva".
7. WHILE la reserva única del Titular tiene `payment_status = PENDING`, THE Sistema_Invitaciones SHALL mostrar la sección de invitaciones deshabilitada con el texto "Pagá la reserva para poder invitar jugadores".
8. IF el Titular intenta crear, revocar o regenerar invitaciones o link de una reserva con `payment_status = PENDING`, THEN THE Sistema_Invitaciones SHALL rechazar la operación con el mensaje "Pagá la reserva para poder invitar jugadores".

### Requirement 7: Visibilidad de aceptados

**User Story:** Como jugador aceptado, quiero ver quiénes más van, para saber con quién juego.

#### Acceptance Criteria

1. WHILE el Invitado tiene una Invitación ACEPTADA, THE Sistema_Invitaciones SHALL mostrarle nombre y apellido del Titular y de los demás aceptados.
2. WHILE la Invitación del usuario está PENDIENTE, RECHAZADA, SALIÓ, REVOCADA o VENCIDA, THE Sistema_Invitaciones SHALL mostrar solo el nombre del organizador y la fecha, hora y cancha, sin la lista de aceptados.
3. THE Sistema_Invitaciones SHALL excluir de toda vista de otros usuarios el email, DNI, teléfono y avatar privado de los aceptados, mostrando solo nombre y apellido.
4. WHEN un VENUE_ADMIN de la sede de la reserva o un ADMIN abre el detalle de la reserva en el Panel, THE Sistema_Invitaciones SHALL mostrar solo los nombres de los Invitados con Invitación ACEPTADA.
5. IF un VENUE_ADMIN consulta una reserva de otra sede, THEN THE Sistema_Invitaciones SHALL devolver una lista vacía de Invitados.
6. THE Sistema_Invitaciones SHALL excluir DNI y teléfono de los Invitados en el detalle del Panel.

### Requirement 8: Cancelación y fin del turno

**User Story:** Como titular, quiero que cancelar mi reserva avise a los invitados, para que no vayan a una cancha que ya no existe.

#### Acceptance Criteria

1. WHEN la reserva pasa a CANCELLED por cualquier camino (cancelación del cliente, de un administrador o de otro proceso), THE Sistema_Invitaciones SHALL cambiar a REVOCADA, con motivo "reserva cancelada", todas las Invitaciones PENDIENTES y ACEPTADAS de esa reserva en la misma transacción.
2. WHEN la reserva pasa a CANCELLED, THE Sistema_Invitaciones SHALL invalidar el Link_Invitación de la reserva.
3. WHEN una Invitación pasa a REVOCADA por cancelación, THE Sistema_Invitaciones SHALL mostrarla al Invitado registrado en su Pestaña_Invitaciones con el texto "Reserva cancelada" y encender su Punto_Azul, de modo que ese cambio sea el aviso a los Invitados.
4. WHEN el Invitado abre una Invitación REVOCADA por cancelación, THE Sistema_Invitaciones SHALL mostrar cancha, fecha y hora de la reserva cancelada sin la lista de aceptados.
5. THE Sistema_Invitaciones SHALL cubrir con un único mecanismo de base de datos todos los caminos que cancelan una reserva, para que ninguno deje Invitaciones activas.
6. THE Sistema_Invitaciones SHALL mantener sin cambios el pago, el precio y las reglas de cancelación de la reserva al invitar, aceptar, rechazar, salir o revocar.
7. WHEN el turno de la reserva empieza, THE Sistema_Invitaciones SHALL tratar como VENCIDAS las Invitaciones PENDIENTES y conservar las ACEPTADAS como historial en solo lectura.

### Requirement 9: Avisos con punto azul

**User Story:** Como usuario, quiero un aviso discreto de invitaciones nuevas, para enterarme sin recibir correos ni notificaciones extra.

#### Acceptance Criteria

1. WHEN un usuario recibe una Invitación nueva o una Invitación suya pasa a REVOCADA, THE Sistema_Invitaciones SHALL encender un Punto_Azul sin número en el ítem "Mis reservas" del menú y del drawer, definidos en `lib/navigation.ts`.
2. WHEN el usuario abre la Pestaña_Invitaciones, THE Sistema_Invitaciones SHALL apagar el Punto_Azul y registrar la fecha de la última revisión con la Hora_Servidor.
3. WHEN una Invitación ACEPTADA, RECHAZADA o SALIÓ es resultado de una acción del propio usuario, THE Sistema_Invitaciones SHALL mantener el Punto_Azul de ese usuario sin cambios.
4. THE Sistema_Invitaciones SHALL limitar los avisos al Punto_Azul y no crear registros en `notifications`, ni enviar emails ni recordatorios automáticos.
5. WHEN el Titular abre `/bookings/[id]`, THE Sistema_Invitaciones SHALL mostrar el estado actual de las respuestas sin enviarle avisos adicionales.

### Requirement 10: Plazo y reloj del servidor

**User Story:** Como organizador de la plataforma, quiero que el plazo y el reloj sean confiables, para evitar invitaciones o aceptaciones fuera de tiempo.

#### Acceptance Criteria

1. THE Sistema_Invitaciones SHALL permitir invitar y aceptar solo mientras la Hora_Servidor sea anterior a `start_datetime` de la reserva.
2. IF el usuario intenta aceptar cuando el turno ya empezó, THEN THE Sistema_Invitaciones SHALL rechazar la operación con el mensaje "El turno ya empezó".
3. IF el usuario intenta aceptar una Invitación de una reserva cancelada o con `payment_status = PENDING`, THEN THE Sistema_Invitaciones SHALL rechazar la operación con un mensaje en español que indique que la reserva ya no está disponible.
4. THE Sistema_Invitaciones SHALL usar la Hora_Servidor para toda decisión de plazo y no el reloj del navegador.
5. THE Sistema_Invitaciones SHALL mostrar fechas y horas en hora de Argentina con los formatos de `lib/datetime.ts`.

### Requirement 11: Privacidad y seguridad de datos

**User Story:** Como responsable de la privacidad, quiero que las invitaciones no expongan datos de más, para que ninguna persona vea información que no le corresponde.

#### Acceptance Criteria

1. THE Sistema_Invitaciones SHALL conservar sin cambios las políticas RLS de `bookings`.
2. THE Sistema_Invitaciones SHALL crear las tablas nuevas con RLS habilitado y sin políticas de acceso directo para los roles `anon` y `authenticated`.
3. THE Sistema_Invitaciones SHALL realizar toda lectura y escritura mediante funciones RPC `security definer` con `search_path` fijo que devuelven solo los campos necesarios para cada pantalla.
4. THE Sistema_Invitaciones SHALL denegar al rol `anon` la ejecución de todas las RPC de invitaciones, incluida la consulta del link.
5. IF una llamada RPC proviene de un usuario sin sesión, THEN THE Sistema_Invitaciones SHALL rechazarla sin devolver datos de la reserva ni el estado del Link_Invitación.
6. WHEN un usuario autenticado consulta una reserva por Token válido, THE Sistema_Invitaciones SHALL devolver únicamente los Datos_Mínimos: cancha, complejo, fecha, hora, nombre del organizador, lugares libres, foto de la cancha, deporte, capacidad y lugares ocupados, sin precio, estado de pago, emails ni ids de usuarios.
7. THE Sistema_Invitaciones SHALL mantener las Invitaciones con un identificador de reserva y un email o usuario únicos por reserva, garantizados por restricciones de la base.
8. THE Sistema_Invitaciones SHALL aplicar las migraciones en el archivo 114.
9. WHEN una cuenta se anonimiza con `anonymize_account`, THE Sistema_Invitaciones SHALL borrar las Invitaciones asociadas a esa cuenta (como Invitado y por su email) mediante el trigger de la base, de modo que no queden email ni nombre del usuario dado de baja.
10. WHEN una cuenta se anonimiza, THE Sistema_Invitaciones SHALL liberar los Lugar_Ocupado de sus Invitaciones ACEPTADAS.

### Requirement 12: Aviso de superposición de horario

**User Story:** Como invitado, quiero un aviso si ya tengo otro turno a la misma hora, para decidir con información.

#### Acceptance Criteria

1. WHEN el Invitado ve una Invitación PENDIENTE y tiene otra reserva propia CONFIRMED o una Invitación ACEPTADA que se superpone en horario, THE Sistema_Invitaciones SHALL mostrar el aviso "Ya tenés otro turno a esa hora".
2. THE Sistema_Invitaciones SHALL permitir aceptar la Invitación aunque exista el aviso del criterio 1.
3. THE Sistema_Invitaciones SHALL comparar horarios como instantes absolutos de `start_datetime` y `end_datetime`.

### Requirement 13: Idioma y mensajes de error

**User Story:** Como usuario de habla hispana de Argentina, quiero mensajes claros en mi idioma, para entender qué pasó cuando algo falla.

#### Acceptance Criteria

1. THE Sistema_Invitaciones SHALL redactar todos los textos de pantalla, errores de base (`RAISE EXCEPTION`) y mensajes de WhatsApp en español rioplatense con voseo.
2. WHEN la base devuelve un error de invitaciones, THE Sistema_Invitaciones SHALL mostrar el texto en español traducido mediante `lib/error-messages.ts`.
3. IF una operación de invitaciones falla por un error no clasificado, THEN THE Sistema_Invitaciones SHALL mostrar el mensaje "No pudimos completar la acción. Probá de nuevo".

### Requirement 14: Documentación

**User Story:** Como integrante del equipo, quiero que las reglas de invitaciones estén documentadas, para que el negocio y el código sigan alineados.

#### Acceptance Criteria

1. WHEN la funcionalidad de invitaciones se implementa, THE Equipo SHALL agregar a `.kiro/steering/negocio.md` una sección de invitaciones a reservas con las reglas de estos requisitos: solo reservas únicas pagadas, link único reutilizable, cupo, estado SALIÓ y reinvitación, revocación por cancelación con Punto_Azul, visibilidad de nombres, ausencia de emails y borrado al anonimizar la cuenta.
2. THE Equipo SHALL registrar en esa sección el número de la migración 114 y los nombres de las funciones RPC creadas.
3. WHEN se revisa `/terminos`, THE Equipo SHALL documentar en `negocio.md` si se agregó una mención de invitaciones o, si no se agregó, que queda como supuesto a confirmar con el área legal.
