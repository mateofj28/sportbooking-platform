# Requirements Document

## Introduction

Conjunto de 17 ajustes de interfaz y de texto sobre SportBooking: corrección de contraste en el login, textos en español rioplatense con voseo (según `diseno.md`), un cambio de flujo tras reservar, horarios no disponibles en gris, un resumen de reembolso al cancelar y fotos de profesores de escuela con subida desde el panel.

Alcance de los textos: frontend (`frontend/src`), emails de las Edge Functions (`supabase/functions`) y mensajes de la base (`RAISE EXCEPTION` y avisos). Cuando un texto cambiado también sale de la base o de una función, el cambio requiere una migración nueva y el redeploy de las funciones afectadas.

Reglas transversales del workspace: fechas y horas con `lib/datetime.ts`, montos con `formatPoints` (créditos) y `formatPrice`, relojes con `lib/clock.ts`, la moneda interna se llama "créditos", y los nombres internos (claves, funciones, tablas) no cambian.

## Glossary

- **Frontend**: aplicación Next.js (`frontend/src`) que ve el usuario.
- **Edge_Functions**: funciones Deno en `supabase/functions` que envían emails y devuelven errores.
- **Base**: base Postgres de Supabase, incluidos sus `RAISE EXCEPTION` y avisos in-app.
- **Migracion_Textos**: migración SQL nueva que redefine las funciones de la Base cuyos mensajes cambian.
- **Pagina_Login**: pantalla de inicio de sesión.
- **Pagina_Registro**: pantalla de registro de cuenta.
- **Landing**: página pública de inicio "SportBooking".
- **Pagina_Complejos**: listado de complejos en la vista de cliente.
- **Pagina_Reserva**: pantalla donde el cliente elige día, horario y duración de una cancha.
- **Selector_Horarios**: componente de elección de horarios (`availability-picker.tsx`).
- **Modal_Pago_Turno_Fijo**: modal "¿Cómo querés pagar el turno fijo?".
- **Pagina_Inicio**: pantalla `frontend/src/app/(client)/inicio/page.tsx`.
- **Mis_Reservas**: pantalla de reservas y turnos fijos del propio usuario.
- **Perfil_Escuela**: perfil público de una escuela (`/escuelas/[id]`).
- **Mis_Hijos**: pantalla donde el adulto responsable carga a sus hijos.
- **Modal_Postulacion**: modal con el que el adulto postula a un hijo a una escuela.
- **Modal_No_Cancelar**: modal que avisa que la reserva no se podrá cancelar por quedar a menos de 24 h.
- **Modal_Cancelar_Reserva**: modal de confirmación al cancelar una reserva.
- **Modal_Cancelar_Serie**: modal de confirmación al cancelar un turno fijo.
- **Panel_Escuela**: panel `/dashboard/school` donde la escuela administra profesores y divisiones.
- **Profesor**: persona de la lista pública de profesores de una escuela, con `photo_url` opcional.
- **Bucket_Profesores**: bucket de Supabase Storage para fotos de profesores.
- **Guard_Foto_Profesor**: validación en la Base que solo acepta fotos de profesores desde la carpeta permitida, equivalente a `guard_profile_avatar` (migración 099).
- **Iniciales**: las letras iniciales del nombre y apellido del Profesor, mostradas cuando no hay foto.
- **Serie**: turno fijo (`recurring_bookings`) con sus reservas.
- **Monto_Reembolso**: suma de lo pagado (`total_price` de reservas con `payment_status = PAID`) que se devuelve en créditos al cancelar.

## Requirements

### Requirement 1: Contraste del campo Email en el login

**User Story:** Como cliente, quiero leer lo que escribo en el campo Email en modo oscuro y en celular, para iniciar sesión sin errores.

#### Acceptance Criteria

1. WHILE el tema es oscuro, THE Pagina_Login SHALL mostrar el texto del campo Email en blanco, igual que el campo de contraseña.
2. WHILE el ancho de pantalla es menor a 640 px y el tema es oscuro, THE Pagina_Login SHALL mostrar el texto del campo Email en blanco.
3. THE Frontend SHALL corregir el contraste en `globals.css` o en el componente del campo, sin hardcodear colores fuera de los tokens del tema.
4. THE Pagina_Login SHALL mostrar el título "¡Hola de nuevo!".
5. THE Pagina_Login SHALL mostrar el subtítulo "Ingresá tus credenciales para continuar".
6. THE Pagina_Login SHALL mostrar el enlace "¿No tenés cuenta? Registrate gratis".

### Requirement 2: Textos de la sección principal y de los pasos de la Landing

**User Story:** Como visitante, quiero textos claros en español rioplatense en la Landing, para entender cómo reservar.

#### Acceptance Criteria

1. THE Landing SHALL mostrar la descripción "Buscá, compará y reservá instalaciones deportivas en segundos. Sin llamadas, sin esperas. Más de 500 canchas disponibles.".
2. THE Landing SHALL mostrar la pregunta "¿Qué deporte buscás?".
3. THE Landing SHALL mostrar el título de pasos "Reservá en 3 simples pasos.".
4. THE Landing SHALL mostrar el paso 1 como "Buscá" con la descripción "Filtrá por deporte, ubicación, fecha y horario disponible.".
5. THE Landing SHALL mostrar el paso 2 como "Elegí tu horario" con la descripción "Seleccioná el día y la hora que más te convenga.".
6. THE Landing SHALL mostrar el paso 3 como "¡Listo!" con la descripción "Confirmá tu reserva y recibí la notificación al instante.".
7. THE Landing SHALL mostrar el número de cada paso en color blanco sobre fondo azul, con la sobrescritura de color forzada (`text-white!`) donde `globals.css` fuerce otro color.

### Requirement 3: Textos de beneficios y llamado a complejos en la Landing

**User Story:** Como visitante o dueño de un complejo, quiero ver los beneficios de la plataforma, para decidir si me registro.

#### Acceptance Criteria

1. THE Landing SHALL mostrar el título "Todo lo que necesitás para jugar".
2. THE Landing SHALL mostrar la descripción de Disponibilidad "Consultá los horarios actualizados y reservá al instante sin sorpresas.".
3. THE Landing SHALL mostrar la descripción de Complejos "Encontrá la cancha más cercana y compará precios entre complejos.".
4. THE Landing SHALL mostrar la descripción de Equipos "Organizá partidos. Invitá amigos y gestioná tus reservas grupales.".
5. THE Landing SHALL mostrar la descripción de Panel "Si tenés un complejo, gestioná reservas, precios y horarios fácilmente.".
6. THE Landing SHALL mostrar el título "¿Tenés un complejo deportivo?".
7. THE Landing SHALL mostrar el texto "Digitalizá tu negocio. Recibí reservas online 24/7, reducí cancelaciones y aumentá la ocupación de tus canchas con nuestro panel de gestión.".
8. THE Landing SHALL mostrar el botón "Registrá tu complejo".

### Requirement 4: Textos de la página de complejos

**User Story:** Como cliente, quiero indicaciones claras en el listado de complejos, para encontrar canchas.

#### Acceptance Criteria

1. THE Pagina_Complejos SHALL mostrar el subtítulo "Elegí un complejo para ver sus canchas disponibles.".
2. IF la búsqueda de complejos no devuelve resultados, THEN THE Pagina_Complejos SHALL mostrar "Intentá con otro nombre.".

### Requirement 5: Textos de la pantalla de reserva y del turno fijo

**User Story:** Como cliente, quiero instrucciones claras al elegir horario y turno fijo, para reservar sin dudas.

#### Acceptance Criteria

1. THE Pagina_Reserva SHALL mostrar la instrucción "Seleccioná el día, horario y duración.".
2. THE Pagina_Reserva SHALL mostrar "Elegí el día" como etiqueta de la reserva única.
3. THE Pagina_Reserva SHALL mostrar "Elegí el día de la semana" como etiqueta del turno fijo.
4. THE Pagina_Reserva SHALL mostrar "Elegí la hora de inicio" como etiqueta de la hora.
5. WHERE el cliente elige turno fijo, THE Pagina_Reserva SHALL mostrar "Se reservarán las próximas 8 fechas de los {día}. Aquellas que no estén disponibles se omitirán. (Te vamos a avisar)", con el día de la semana elegido en plural y en minúscula.
6. WHERE el cliente elige turno fijo, THE Pagina_Reserva SHALL mostrar "Al crear el turno elegís si pagás todas las fechas, solo la próxima, o si lo hacés individualmente.".

### Requirement 6: Modal de pago del turno fijo

**User Story:** Como cliente, quiero entender las opciones de pago del turno fijo, para elegir la que me conviene.

#### Acceptance Criteria

1. THE Modal_Pago_Turno_Fijo SHALL mostrar el título "¿Cómo querés pagar el turno fijo?".
2. THE Modal_Pago_Turno_Fijo SHALL mostrar la opción "Pagar todo" con la descripción "{monto} créditos por las {n} fechas.", donde `{monto}` es el total real calculado con `formatPoints` y `{n}` es la cantidad real de fechas.
3. THE Modal_Pago_Turno_Fijo SHALL mostrar la opción "Pagar solo la próxima fecha" con la descripción "{monto} créditos. Al resto las pagás después.", donde `{monto}` es el precio real de la próxima fecha con `formatPoints`.
4. THE Modal_Pago_Turno_Fijo SHALL mostrar la opción "Crear fechas y pagar después" con la descripción "Pagás individualmente cada fecha desde “Mis reservas”. Límite de abono: 24hs antes. Si no se abona, el turno se cancela.".
5. THE Modal_Pago_Turno_Fijo SHALL mostrar el aviso "Si alguna fecha no llega a estar disponible, se cancelará automáticamente y no será cobrada.".
6. THE Modal_Pago_Turno_Fijo SHALL conservar los modos de pago ALL, NEXT y NONE de `create-recurring` sin cambios de comportamiento.

### Requirement 7: Horarios no disponibles en gris

**User Story:** Como cliente, quiero distinguir de un vistazo los horarios ocupados, para elegir más rápido.

#### Acceptance Criteria

1. WHILE un horario del Selector_Horarios no está disponible (reservado, bloqueado o pasado), THE Selector_Horarios SHALL mostrarlo en gris con el token `default` del tema.
2. WHILE un horario del Selector_Horarios está disponible, THE Selector_Horarios SHALL mostrarlo con el estilo actual de horario elegible.
3. WHEN el cliente intenta confirmar un horario que dejó de estar disponible, THE Pagina_Reserva SHALL mantener la validación actual y mostrar el aviso "El turno de las {hora} ya no está disponible. Elegí otro horario.", con `{hora}` formateada con `formatClock`.
4. THE Selector_Horarios SHALL indicar el estado no disponible también con un atributo accesible (por ejemplo `aria-disabled`), sin depender solo del color.

### Requirement 8: Redirección tras reservar

**User Story:** Como cliente, quiero ir directo a mis reservas al reservar, para ver el resultado sin pasos intermedios.

#### Acceptance Criteria

1. WHEN una reserva única se crea con éxito, THE Frontend SHALL redirigir al cliente a "Mis reservas" con `next/link` o `router.push`, sin mostrar un cartel intermedio de confirmación.
2. WHEN un turno fijo se crea con éxito, THE Frontend SHALL redirigir al cliente a "Mis reservas" sin cartel intermedio.
3. IF la creación de la reserva falla, THEN THE Frontend SHALL permanecer en la Pagina_Reserva y mostrar el error traducido con `toAppError`.
4. WHEN el cliente llega a "Mis reservas" tras reservar, THE Mis_Reservas SHALL mostrar la reserva nueva sin recargar la página manualmente.

### Requirement 9: Textos del registro

**User Story:** Como visitante, quiero un registro con textos claros y legibles, para crear mi cuenta.

#### Acceptance Criteria

1. THE Pagina_Registro SHALL mostrar el título "Unite a la comunidad deportiva más grande.".
2. THE Pagina_Registro SHALL mostrar el subtítulo "Creá tu cuenta y empezá a jugar hoy mismo.".
3. THE Pagina_Registro SHALL mostrar la instrucción "Completá tus datos para empezar a reservar.".
4. THE Pagina_Registro SHALL mostrar "Repetir contraseña" como etiqueta y "Repetí tu contraseña" como texto de ayuda del campo de confirmación.
5. THE Pagina_Registro SHALL mostrar "Reservá en 30 segundos." y "Gestioná tus reservas." en el panel violeta.
6. THE Pagina_Registro SHALL mostrar en blanco los textos del panel violeta que hoy se ven en negro, con la sobrescritura de color forzada donde `globals.css` fuerce otro color.

### Requirement 10: Textos de Inicio

**User Story:** Como cliente, quiero un inicio con textos naturales, para orientarme.

#### Acceptance Criteria

1. THE Pagina_Inicio SHALL mostrar "Agendá tu próximo partido" en lugar de "¿Listo para tu próximo partido?".
2. IF el cliente no tiene reservas próximas, THEN THE Pagina_Inicio SHALL mostrar "No tenés reservas próximas.".
3. THE Pagina_Inicio SHALL mostrar el título "Explorá por deporte".
4. THE Pagina_Inicio SHALL mostrar el nombre "Fútbol" con tilde en todo texto visible.
5. THE Frontend SHALL conservar sin cambios las claves internas normalizadas de los deportes (por ejemplo `futbol`).

### Requirement 11: Textos de Mis reservas

**User Story:** Como cliente, quiero textos correctos en Mis reservas, para entender el estado de mi lista.

#### Acceptance Criteria

1. THE Mis_Reservas SHALL mostrar el subtítulo "Gestioná todas tus reservas deportivas".
2. IF la pestaña de próximas reservas está vacía, THEN THE Mis_Reservas SHALL mostrar "No hay reservas próximas".
3. IF el cliente no tiene reservas, THEN THE Mis_Reservas SHALL mostrar "No tenés reservas".
4. IF el cliente no tiene turnos fijos, THEN THE Mis_Reservas SHALL mostrar "No tenés turnos fijos".

### Requirement 12: Perfil de la escuela y fotos de profesores

**User Story:** Como adulto responsable, quiero ver un perfil de escuela claro y con las fotos de los profesores, para decidir la postulación.

#### Acceptance Criteria

1. THE Perfil_Escuela SHALL mostrar el banner "Postulá a tu hijo/a" con el texto "Para acceder a la evaluación se abona la primera cuota. Si no queda seleccionado/a, te reintegramos el 100% del dinero.".
2. THE Frontend SHALL mostrar "Séptima" donde hoy se muestra "Septima" y "Octava" donde hoy se muestra "Octaba".
3. IF "Septima" u "Octaba" provienen de datos guardados en la Base, THEN THE Migracion_Textos SHALL corregir esos valores existentes.
4. IF "Septima" u "Octaba" provienen de texto fijo del código, THEN THE Frontend SHALL corregirlos en el código.
5. WHEN un Profesor tiene `photo_url`, THE Perfil_Escuela SHALL mostrar su foto.
6. IF un Profesor no tiene `photo_url` o la imagen falla al cargar, THEN THE Perfil_Escuela SHALL mostrar las Iniciales del Profesor mediante `MediaImage` o un avatar equivalente.
7. THE Panel_Escuela SHALL permitir a un administrador de la escuela subir una foto de Profesor en formato JPG, PNG o WebP de hasta 5 MB.
8. WHEN el administrador sube una foto válida, THE Frontend SHALL guardar la URL en `photo_url` mediante `useSaveTeacher` y `p_photo_url`.
9. THE Panel_Escuela SHALL permitir quitar la foto de un Profesor.
10. IF el archivo no es JPG, PNG o WebP, o supera 5 MB, THEN THE Panel_Escuela SHALL rechazarlo con un mensaje de error en español.
11. IF no existe un bucket adecuado para las fotos de profesores, THEN THE Migracion_Textos SHALL crear el Bucket_Profesores público y sus políticas de subida. IF ya existe un bucket adecuado (el bucket `schools`), THEN THE Migracion_Textos SHALL NOT crear ni redefinir ningún bucket ni política, y SHALL documentar en la migración cuál se usa.
12. THE Base SHALL aplicar el Guard_Foto_Profesor para aceptar únicamente URLs de `photo_url` que pertenezcan a la carpeta de la escuela en el bucket elegido.
13. IF una URL de `photo_url` apunta fuera de la carpeta permitida, THEN THE Base SHALL rechazar el guardado con un `RAISE EXCEPTION` en español.
14. IF un usuario que no es administrador de la escuela intenta subir al Bucket_Profesores, THEN THE Base SHALL denegar la subida.

### Requirement 13: Textos de Mis hijos

**User Story:** Como adulto responsable, quiero textos claros al agregar hijos, para cargarlos y postularlos.

#### Acceptance Criteria

1. THE Mis_Hijos SHALL mostrar el botón "+Agregar hijo/a".
2. THE Mis_Hijos SHALL mostrar el título de modal "Agregar a mi hijo/a".
3. THE Mis_Hijos SHALL mostrar "Estos datos solo los ve la escuela a la que se postula.".
4. IF un hijo no tiene postulaciones, THEN THE Mis_Hijos SHALL mostrar "Sin escuelas todavía. Buscá una y postulalo/a" con "buscá una" como enlace a la lista de escuelas.
5. WHEN el cliente llega a la lista de escuelas desde ese enlace, THE Frontend SHALL omitir el banner "Postulá a tu hijo/a" en esa vista.
6. THE Mis_Hijos SHALL mostrar el título "Sin postular a esta escuela:".
7. THE Mis_Hijos SHALL mostrar el título "Agregar y postular.".

### Requirement 14: Textos del modal de postulación

**User Story:** Como adulto responsable, quiero entender qué pasa con la cuota y con la división al postular, para decidir con información.

#### Acceptance Criteria

1. THE Modal_Postulacion SHALL mostrar "Al pasar la aprobación la escuela puede reubicarlo/a en otra división.".
2. THE Modal_Postulacion SHALL mostrar la pregunta de verificación "¿Cuánto es 2+2?".
3. THE Modal_Postulacion SHALL mostrar "Si es aprobado/a por la escuela, la primera cuota se cobra con lo retenido. Caso contrario, te devolvemos los créditos. Una vez que la cuota es abonada no hay devolución.".
4. THE Frontend SHALL conservar la validación actual de la respuesta de verificación.

### Requirement 15: Texto del modal de no cancelación

**User Story:** Como cliente, quiero saber que no podré cancelar una reserva cercana, para decidir antes de pagar.

#### Acceptance Criteria

1. WHEN el cliente confirma una reserva única o un turno fijo cuyo inicio está a menos de 24 horas, THE Modal_No_Cancelar SHALL mostrarse.
2. THE Modal_No_Cancelar SHALL mostrar "Las reservas solo pueden ser canceladas hasta 24hs antes del inicio del turno. La reserva que estás a punto de realizar no cumple con estos requisitos por lo que una vez confirmado el pago no vas a poder cancelar.".
3. THE Modal_No_Cancelar SHALL mostrar el título "No vas a poder cancelar".
4. THE Frontend SHALL evaluar las 24 horas con `serverNow()` de `lib/clock.ts`.

### Requirement 16: Confirmación de cancelación con reembolso

**User Story:** Como cliente, quiero ver cuánto me devuelven antes de cancelar una reserva, para confirmar con certeza.

#### Acceptance Criteria

1. WHEN el cliente abre la cancelación de una reserva, THE Modal_Cancelar_Reserva SHALL mostrar "¿Querés cancelar la reserva en {cancha} el día {fecha}? Esta acción no se puede deshacer.", con `{cancha}` el nombre real de la cancha y `{fecha}` la fecha en letras completa en hora de Argentina (por ejemplo "miércoles 23 de diciembre de 2026") obtenida de `lib/datetime.ts`.
2. WHERE la reserva está pagada, THE Modal_Cancelar_Reserva SHALL agregar "(Al aceptar te devolvemos {monto} créditos a tu billetera)", con `{monto}` igual a `total_price` formateado con `formatPoints`.
3. IF la reserva no está pagada, THEN THE Modal_Cancelar_Reserva SHALL omitir la frase de devolución.
4. THE Frontend SHALL reemplazar el texto anterior "¿Seguro que deseas…?" en todas las pantallas de cancelación de reserva.
5. WHEN una reserva pagada se cancela, THE Base SHALL devolver el 100% de lo pagado, igual que hoy (`cancel_booking`).

### Requirement 17: Confirmación de cancelación de turno fijo con reembolso

**User Story:** Como cliente, quiero ver cuántas fechas se cancelan y cuánto me devuelven, para confirmar con certeza.

#### Acceptance Criteria

1. WHEN el cliente abre la cancelación de una Serie, THE Modal_Cancelar_Serie SHALL mostrar "Se cancelarán todas las reservas posteriores de este turno fijo ({n} próximas). Las reservas pasadas no se modifican, y las reservas que empiezan en menos de 24hs se mantienen.", con `{n}` igual a la cantidad real de fechas que la cancelación va a cancelar.
2. WHERE la Serie tiene fechas pagadas que se van a cancelar, THE Modal_Cancelar_Serie SHALL agregar "Por las fechas que ya fueron abonadas (y canceladas) se te devuelven {monto} créditos.", con `{monto}` igual al Monto_Reembolso real formateado con `formatPoints`.
3. IF la Serie no tiene fechas pagadas para cancelar, THEN THE Modal_Cancelar_Serie SHALL omitir la frase de devolución.
4. THE Modal_Cancelar_Serie SHALL terminar con "Esta acción no se puede deshacer.".
5. THE Frontend SHALL calcular `{n}` y Monto_Reembolso solo con las reservas `CONFIRMED` de la Serie cuyo inicio está a 24 horas o más de `serverNow()`, igual que la regla de `cancel_recurring`.
6. WHERE el usuario que cancela es un administrador sobre la serie de otra persona, THE Modal_Cancelar_Serie SHALL contar todas las fechas futuras `CONFIRMED`, sin el límite de 24 horas.
7. THE Frontend SHALL obtener el Monto_Reembolso mediante una RPC de lectura nueva o mediante cálculo en cliente con las reservas pagadas de la Serie, y el resultado SHALL coincidir con el monto efectivamente devuelto por la cancelación.

### Requirement 18: Voseo en emails y mensajes de la base

**User Story:** Como usuario, quiero que los emails y los errores de la base también usen voseo, para una experiencia consistente.

#### Acceptance Criteria

1. THE Edge_Functions SHALL usar español rioplatense con voseo en los textos de emails y errores que cambian por los requisitos 1 a 17 y que también salen de ellas.
2. IF hay funciones de la Base cuyos `RAISE EXCEPTION` o avisos in-app contienen textos cambiados por los requisitos 1 a 17, THEN THE Migracion_Textos SHALL redefinir esas funciones sin alterar su lógica. IF no hay mensajes a cambiar, THEN THE Migracion_Textos SHALL NOT redefinir ninguna función.
3. THE Migracion_Textos SHALL numerarse como la siguiente migración disponible en `supabase/migrations`.
4. WHEN las Edge_Functions cambian, THE equipo SHALL redeployar las funciones afectadas.
5. THE Frontend SHALL traducir cualquier mensaje nuevo en inglés mediante `lib/error-messages.ts`.
6. THE Frontend SHALL mostrar las fechas y horas nuevas con `lib/datetime.ts` y los montos con `formatPoints` o `formatPrice`, sin armar formatos a mano.
7. WHEN se terminan los cambios, THE Frontend SHALL compilar con `npx next build` sin errores.
