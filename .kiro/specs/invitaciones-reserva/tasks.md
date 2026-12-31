# Implementation Plan: Invitaciones a reservas

## Overview

Se implementa en este orden: migración 114 (tablas, funciones internas, triggers y RPC), funciones puras de `lib/` con sus pruebas de propiedades, hooks, pantallas, pruebas SQL, documentación en `negocio.md` y verificación general. El lenguaje es TypeScript (frontend Next.js + HeroUI) y SQL/plpgsql (Supabase). Todo el acceso a datos pasa por RPC `security definer`; no se tocan las políticas RLS de `bookings` ni se agregan columnas a `bookings`.

Reglas clave ya reflejadas en las tareas: solo las reservas únicas **pagadas** (`CONFIRMED` + `PAID`) permiten invitar, aceptar y ver o generar el link; quien salió (SALIÓ) no vuelve a aceptar por su cuenta; el link sin sesión no muestra datos; el rol `anon` no ejecuta ninguna RPC de invitaciones.

## Tasks

- [x] 1. Migración `supabase/migrations/114_booking_invitations.sql`
  - [x] 1.1 Crear tablas, índices, RLS cerrado y funciones internas
    - Crear `booking_invitations`, `booking_invite_links` y `booking_invitations_seen` con sus CHECK, índices únicos parciales e índice `profiles_email_lower_idx`
    - Activar RLS sin políticas y `REVOKE ALL` para `PUBLIC`, `anon` y `authenticated`
    - Crear las funciones internas: `invitation_normalize_email`, `invitation_email_ok`, `invitation_effective_status`, `invitation_lock_booking`, `invitation_booking_open`, `invitation_my_email`, `invitation_find_mine`, `invitation_overlap`, `invitation_accept_core`, todas sin privilegios para `anon` ni `authenticated`
    - `invitation_booking_open` exige reserva única, `status = CONFIRMED`, `payment_status = PAID` y turno futuro según `server_now()`
    - Mensajes de error en español con voseo y códigos `IV001` a `IV014`, incluidos "Pagá la reserva para poder invitar jugadores" (reserva impaga), "Pedile al organizador que te invite de nuevo" (SALIÓ) y el de reserva no disponible
    - _Requirements: 1.9, 1.10, 5.7, 10.1, 10.3, 10.4, 11.2, 11.3, 11.7, 11.8, 12.3, 13.1_

  - [x] 1.2 Crear los triggers
    - `booking_invitations_capacity_guard` (BEFORE INSERT OR UPDATE OF status, bloquea la reserva con `FOR UPDATE`, cuenta al titular como un lugar)
    - `bookings_revoke_invitations` (AFTER UPDATE OF status ON bookings, revoca `PENDING` y `ACCEPTED` con motivo `BOOKING_CANCELLED` y borra el link; único mecanismo para todos los caminos de cancelación)
    - `booking_invitations_touch` con `set_updated_at()`
    - `profiles_anonymize_invitations` (AFTER UPDATE OF is_active, borra las filas de la cuenta anonimizada como invitado y por su email, y con eso libera sus lugares aceptados; el diseño lo marca como agregado a confirmar por el dueño)
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.7, 8.1, 8.2, 8.5, 11.9, 11.10_

  - [x] 1.3 Crear las RPC del titular
    - `booking_invitations_owner`, `invite_booking_by_email`, `get_booking_invite_link`, `regenerate_booking_invite_link`, `revoke_booking_invitation`
    - Orden de chequeos: dueño, elegible, **reserva pagada** (impaga → "Pagá la reserva para poder invitar jugadores", también al obtener, regenerar o revocar), formato, autoinvitación, duplicado, límite de 50; reactivar sin duplicar filas; respuesta idéntica exista o no la cuenta
    - `booking_invitations_owner` informa que invitar está deshabilitado por falta de pago para que la pantalla muestre el texto correcto, sin devolver link
    - Token de 64 caracteres hexadecimales con `gen_random_uuid()`; lista del titular con `name` solo si la fila respondió
    - `SECURITY DEFINER`, `SET search_path = public`, rechazo sin sesión, `GRANT EXECUTE` solo a `authenticated`
    - _Requirements: 1.1, 1.3, 1.5, 1.6, 1.7, 1.8, 1.9, 1.10, 2.1, 2.2, 2.3, 2.5, 2.6, 2.7, 6.1, 6.2, 6.3, 6.4, 6.6, 6.7, 6.8, 11.3, 11.4, 11.5_

  - [x] 1.4 Crear las RPC del invitado y las del link
    - `my_booking_invitations` (últimas 100, con `fetchedAt`), `booking_invitation_detail`, `accept_booking_invitation`, `decline_booking_invitation`, `leave_booking_invitation`
    - `booking_invitation_by_token`, `accept_invitation_by_token`, `decline_invitation_by_token` con la misma respuesta uniforme para token inexistente, regenerado, reserva cancelada, reserva impaga o turno empezado
    - Una Invitación en SALIÓ no puede aceptar ni desde la app ni desde el link: rechazo con "Pedile al organizador que te invite de nuevo"; el link devuelve su estado SALIÓ sin acción de aceptar
    - Aceptar en reserva cancelada o impaga se rechaza con mensaje en español de reserva no disponible; turno empezado, con "El turno ya empezó"
    - Banderas `canAccept`, `canDecline`, `canLeave`, `overlap`, `readOnly`, `freeSpots` calculadas con `server_now()`; `guests` solo si el estado propio es `ACCEPTED`
    - Datos mínimos en las respuestas: sin precio, pago, ids de usuarios ni emails; las RPC por token exigen sesión
    - _Requirements: 1.2, 1.4, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, 3.9, 3.10, 3.11, 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 4.8, 7.1, 7.2, 7.3, 8.3, 8.4, 8.7, 10.1, 10.2, 10.3, 10.4, 11.4, 11.5, 11.6, 12.1, 12.2_

  - [x] 1.5 Crear las RPC de punto azul y de administración, y cerrar permisos
    - `my_booking_invitations_unseen`, `mark_booking_invitations_seen` (monótona e idempotente, tope en `server_now()`), `admin_booking_guests` (ADMIN, o VENUE_ADMIN de la sede; si no, `[]`; solo nombres)
    - Bloque final que revoca `EXECUTE` a `PUBLIC` y `anon` en **todas** las RPC de invitaciones (incluidas las de link) y lo concede a `authenticated`
    - _Requirements: 7.4, 7.5, 7.6, 9.1, 9.2, 9.3, 9.4, 11.3, 11.4, 11.5_

- [x] 2. Funciones puras de `lib/` y sus pruebas
  - [x] 2.1 Crear `frontend/src/lib/invitations.ts`
    - Tipos (`InvitationStatus`, `EffectiveStatus`, `OwnerInvitation`, `OwnerInvitationsData`, `MyInvitation`, `InvitationDetail`, `TokenInfo`), `INVITATION_MAX = 50`
    - `normalizeEmail`, `isValidInviteEmail`, `isPlausibleToken`, `invitationUrl`, `invitationShareText`, `invitationStatusMeta`, `groupInvitations`, `placesLabel`
    - `INVITATION_MESSAGES` (incluye "Pagá la reserva para poder invitar jugadores" y "Pedile al organizador que te invite de nuevo"), `INVITATION_FALLBACK`, `invitationErrorMessage` con `translateError`
    - `OwnerInvitationsData` expone si invitar está deshabilitado por falta de pago
    - Fechas con `formatDateShortAr` y `formatTimeAr` de `lib/datetime.ts`
    - _Requirements: 1.1, 1.5, 1.10, 2.4, 3.9, 4.1, 6.7, 8.3, 10.5, 13.1, 13.2, 13.3_

  - [x] 2.2 Crear `frontend/src/lib/redirect.ts`
    - `safeNextPath(raw)`: solo rutas internas, sin `//`, `/\`, esquema ni saltos de línea, máximo 300 caracteres
    - `withNext(path, next)`
    - _Requirements: 3.1_

  - [x] 2.3 Sumar `whatsappShareUrl(text)` a `frontend/src/lib/whatsapp.ts`
    - `https://wa.me/?text=<encoded>`; no modificar `whatsappUrl` existente
    - _Requirements: 2.4_

  - [x] 2.4 Agregar el punto azul a `frontend/src/lib/navigation.ts`
    - `NavContext.invitations?: boolean` y `dot: "invitations"` en la sección `reservas`
    - _Requirements: 9.1_

  - [ ]* 2.5 Escribir la prueba de propiedad de normalización de email en `lib/invitations.test.ts`
    - **Property 1: Normalización de email**
    - **Validates: Requirements 1.1, 1.5, 11.7**

  - [ ]* 2.6 Escribir la prueba de propiedad de mensajes de error en `lib/invitations.test.ts`
    - **Property 16: Los mensajes de error están en español y los desconocidos caen al genérico**
    - Incluir los mensajes nuevos de reserva impaga y de SALIÓ
    - **Validates: Requirements 13.1, 13.2, 13.3**

  - [ ]* 2.7 Escribir la prueba de propiedad de agrupación en `lib/invitations.test.ts`
    - **Property 17: La agrupación de la pestaña es una partición**
    - Incluir ejemplos de `invitationStatusMeta` ("Reserva cancelada", "Salió" para el titular, "Saliste" para el invitado)
    - **Validates: Requirements 4.1, 8.3**

  - [ ]* 2.8 Escribir la prueba de propiedad del texto de WhatsApp
    - **Property 15: El texto de WhatsApp conserva los datos y se recupera tal cual**
    - En `lib/invitations.test.ts`; sumar `lib/whatsapp.test.ts` para comprobar que `whatsappUrl` no cambia
    - **Validates: Requirements 2.4, 10.5**

  - [ ]* 2.9 Escribir `lib/redirect.test.ts`
    - **Property 14: Redirección posterior al login solo a rutas internas**
    - Ejemplos: `//evil.com`, `/\evil.com`, `https://x`, `javascript:` y `/invitacion/<64 hex>`
    - **Validates: Requirements 3.1**

  - [ ]* 2.10 Escribir `lib/navigation.test.ts`
    - `reservas` tiene `dot: "invitations"` y se ve para CLIENT, ADMIN, VENUE_ADMIN y TRAINER
    - _Requirements: 9.1_

- [x] 3. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 4. Hooks
  - [x] 4.1 Crear `frontend/src/hooks/use-invitations.ts`
    - `useBookingInvitations` (con `staleTime: 0` y `refetchOnWindowFocus`), `useInviteByEmail`, `useRevokeInvitation`, `useGetInviteLink`, `useRegenerateInviteLink`, `useMyInvitations`, `useInvitationDetail`, `useAcceptInvitation`, `useDeclineInvitation`, `useLeaveInvitation`, `useInvitationByToken`, `useAcceptByToken`, `useDeclineByToken`, `useInvitationsUnseen` (`staleTime: 60_000`), `useMarkInvitationsSeen`, `useAdminBookingGuests`
    - `callRpc` con `throw toAppError(error, INVITATION_FALLBACK)`; toda mutación invalida `['invitations']`
    - `useInvitationByToken` solo se habilita con sesión (el rol `anon` no ejecuta RPC)
    - _Requirements: 3.1, 4.1, 4.5, 9.2, 11.4, 13.2, 13.3_

  - [x] 4.2 Invalidar `['invitations']` desde `useCancelBooking` en `frontend/src/hooks/use-bookings.ts`
    - Sumar la clave a `invalidateAll`
    - _Requirements: 8.1, 8.3_

- [x] 5. Pantallas y componentes
  - [x] 5.1 Crear `components/invitations/invitations-section.tsx`
    - Lugares ocupados sobre cupo, formulario de email con error bajo el campo, lista con email o nombre y estado, botón "Revocar", solo lectura con `canInvite=false`
    - Con la reserva impaga la sección se muestra **deshabilitada**, sin formulario, link ni acciones, con el texto "Pagá la reserva para poder invitar jugadores"
    - Link: "Crear link para compartir", `<a href={whatsappShareUrl(text)} target="_blank">`, "Copiar link" y "Generar uno nuevo" con confirmación
    - Botones y campos según `diseno.md`; íconos de `@heroicons/react/24/outline`
    - _Requirements: 1.1, 1.5, 1.6, 1.7, 1.10, 2.1, 2.3, 2.4, 2.7, 6.1, 6.2, 6.3, 6.6, 6.7, 6.8, 13.1_

  - [x] 5.2 Montar `InvitationsSection` en `frontend/src/app/(client)/bookings/[id]/page.tsx`
    - Solo si la reserva no es de turno fijo y `booking.userId === user.id`; se monta también con la reserva impaga, para mostrar la sección deshabilitada
    - _Requirements: 6.4, 6.5, 6.7, 9.5_

  - [x] 5.3 Crear `components/invitations/my-invitations-tab.tsx`
    - Tres bloques con `groupInvitations`, aviso "Ya tenés otro turno a esa hora" sin deshabilitar "Aceptar", acciones según banderas (sin "Aceptar" en SALIÓ), "Reserva cancelada" para las revocadas por cancelación
    - Llamar a `useMarkInvitationsSeen(fetchedAt)` una sola vez si el punto está encendido
    - _Requirements: 3.10, 4.1, 4.2, 4.3, 4.4, 4.7, 8.3, 9.2, 12.1, 12.2_

  - [x] 5.4 Agregar la pestaña "Invitaciones" a `frontend/src/app/(client)/bookings/page.tsx`
    - Cuarta pestaña con `?tab=invitaciones` y punto azul según `useInvitationsUnseen`
    - _Requirements: 4.1, 9.1, 9.2_

  - [x] 5.5 Crear el detalle del invitado `frontend/src/app/(client)/bookings/invitaciones/[id]/page.tsx`
    - Solo lectura: cancha, complejo, fecha, hora, organizador y lista de aceptados solo si el estado propio es `ACCEPTED`; sin precio ni datos de pago; acciones según banderas
    - Una Invitación REVOCADA por cancelación muestra cancha, fecha y hora sin la lista de aceptados
    - _Requirements: 4.6, 7.1, 7.2, 7.3, 8.4, 10.5_

  - [x] 5.6 Crear `app/(client)/invitacion/layout.tsx` y `app/(client)/invitacion/[token]/page.tsx`
    - Layout con `metadata = { referrer: "no-referrer", robots: { index: false } }`
    - Estados: sin sesión (solo enlaces de iniciar sesión o registrarse con `withNext`; no llama a la base ni muestra datos ni estado del link), token de formato inválido, no disponible, reserva cancelada o impaga ("Este link ya no está disponible"), propia reserva ("Esta es tu propia reserva" sin Aceptar), abierta (Aceptar y Rechazar), aceptada (estado y Salir), rechazada, revocada
    - Estado SALIÓ: "Saliste de este turno" y "Pedile al organizador que te invite de nuevo", sin acción de aceptar
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, 3.9, 3.10, 3.11, 11.5, 11.6_

  - [x] 5.7 Dibujar el punto azul en `navbar.tsx` y `mobile-drawer.tsx`
    - `navCtx.invitations` desde `useInvitationsUnseen`; `dot` en el ítem "Mis Reservas" del menú del avatar; sumar `navCtx.invitations` al botón de menú del celular; `aria-label="Tenés una invitación nueva"`
    - _Requirements: 9.1_

  - [x] 5.8 Soportar `?next=` en `frontend/src/app/(auth)/login/page.tsx`
    - Tras iniciar sesión navegar a `safeNextPath(...)` leyendo `window.location.search`; sin `next`, el comportamiento actual
    - _Requirements: 3.1_

  - [x] 5.9 Soportar `?next=` en el registro (`register/page.tsx` y `hooks/use-auth.ts`)
    - `emailRedirectTo` pasa a `${origin}/login?next=<encoded>`; `RegisterData` recibe `next` opcional; el enlace "Iniciá sesión" conserva `next`
    - _Requirements: 3.1_

  - [x] 5.10 Mostrar "Jugadores confirmados" en `frontend/src/app/(admin)/dashboard/bookings/[id]/page.tsx`
    - Tarjeta con nombres de `useAdminBookingGuests`; oculta si la lista está vacía; sin DNI ni teléfono
    - _Requirements: 7.4, 7.5, 7.6_

  - [ ]* 5.11 Escribir `components/invitations/invitations-section.test.tsx`
    - Hooks simulados: lista con email y nombre según estado, ocupados sobre cupo, formulario deshabilitado con `canInvite=false`
    - Reserva impaga: sección deshabilitada con "Pagá la reserva para poder invitar jugadores", sin formulario ni link
    - _Requirements: 6.1, 6.3, 6.6, 6.7_

  - [ ]* 5.12 Escribir `components/invitations/invitation-link-page.test.tsx`
    - Sin sesión (solo enlaces con `next`, sin llamadas a hooks de datos y sin datos de la reserva), token inválido, propia reserva, aceptada con "Salir", abierta con Aceptar y Rechazar
    - Estado SALIÓ: "Saliste de este turno" y "Pedile al organizador que te invite de nuevo", sin botón Aceptar
    - Link de reserva impaga: "Este link ya no está disponible"
    - _Requirements: 3.1, 3.2, 3.5, 3.6, 3.8, 3.9, 3.11_

  - [ ]* 5.13 Escribir `components/invitations/my-invitations-tab.test.tsx`
    - Tres grupos, aviso de superposición sin deshabilitar "Aceptar", "visto" llamado una sola vez con `fetchedAt`, sin "Aceptar" para SALIÓ
    - _Requirements: 3.10, 9.2, 12.1, 12.2_

  - [ ]* 5.14 Escribir `components/layout/nav-dot.test.tsx`
    - El ítem "Mis Reservas" del menú y del drawer dibuja el punto con `navCtx.invitations = true` y no lo dibuja con `false`
    - _Requirements: 9.1_

- [x] 6. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 7. Pruebas SQL en `supabase/tests` (se corren a mano con `psql`, no son parte de `npm test`)
  - [ ]* 7.1 Escribir `booking_invitations.sql` (ejemplos y bordes)
    - RLS activo y sin políticas, sin privilegios para `anon`/`authenticated`, `prosecdef` y `proconfig` de las RPC, políticas de `bookings` sin cambios, mensajes exactos de cada `IV0xx`, límite de 50, turno fijo y reservas canceladas rechazadas, `has_function_privilege('anon', …)` falso para **todas** las RPC (incluidas las de link), existencia de la migración 114, tabla de emails válidos e inválidos
    - Una Invitación en SALIÓ no puede aceptar por RPC ni por token ("Pedile al organizador que te invite de nuevo")
    - Llamada sin sesión a las RPC por token: rechazo sin datos de la reserva
    - _Requirements: 1.5, 1.6, 3.10, 6.3, 6.5, 6.6, 11.1, 11.2, 11.3, 11.4, 11.5, 11.7, 11.8_

  - [ ]* 7.2 Escribir `booking_invitations_prop_02.sql`
    - **Property 2: Unicidad por email y por usuario, con reactivación sin duplicados**
    - Modelo aleatorio con `setseed` fijo; `INSERT` directo duplicado falla por restricción
    - **Validates: Requirements 1.7, 1.8, 11.7**

  - [ ]* 7.3 Escribir `booking_invitations_prop_03.sql`
    - **Property 3: Transiciones de estado legales**
    - Incluir que SALIÓ → ACEPTADA por cuenta propia se rechaza y que solo el titular reinvita (SALIÓ → PENDIENTE)
    - **Validates: Requirements 3.3, 3.4, 3.10, 4.2, 4.3, 4.4, 4.7, 4.8, 6.2**

  - [ ]* 7.4 Escribir `booking_invitations_prop_04.sql`
    - **Property 4: El cupo nunca se excede**
    - Incluye `INSERT` y `UPDATE` directos que exceden el cupo y capacidad nula
    - **Validates: Requirements 4.2, 4.4, 5.1, 5.2, 5.3, 5.5, 5.6, 5.7**

  - [ ]* 7.5 Escribir `booking_invitations_prop_05.sql`
    - **Property 5: Cancelar revoca todo, por cualquier camino**
    - Cubre `cancel_booking`, `UPDATE` directo del cron y cancelación de administrador
    - **Validates: Requirements 8.1, 8.2, 8.5**

  - [ ]* 7.6 Escribir `booking_invitations_prop_06.sql`
    - **Property 6: Plazo según la hora del servidor**
    - Retrocede `start_datetime` dentro de la transacción para simular turno empezado
    - **Validates: Requirements 6.6, 8.7, 10.1, 10.2, 10.4**

  - [ ]* 7.7 Escribir `booking_invitations_prop_07.sql`
    - **Property 7: Las respuestas no exponen datos de más**
    - Valores centinela de DNI, teléfono, email y avatar buscados en `result::text` para cada combinación rol × RPC
    - **Validates: Requirements 1.9, 4.6, 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 11.6**

  - [ ]* 7.8 Escribir `booking_invitations_prop_08.sql`
    - **Property 8: Un solo link, rotación y respuesta uniforme**
    - **Validates: Requirements 2.1, 2.2, 2.3, 3.6, 3.7**

  - [ ]* 7.9 Escribir `booking_invitations_prop_09.sql`
    - **Property 9: Autorización**
    - Incluye llamadas sin sesión y con rol `anon` a todas las RPC
    - **Validates: Requirements 2.6, 4.5, 6.4, 11.4, 11.5**

  - [ ]* 7.10 Escribir `booking_invitations_prop_10.sql`
    - **Property 10: Punto azul**
    - **Validates: Requirements 9.1, 9.2, 9.3**

  - [ ]* 7.11 Escribir `booking_invitations_prop_11.sql`
    - **Property 11: Solo se invita por email a usuarios registrados**
    - **Validates: Requirements 1.2, 1.3, 1.4, 1.9**

  - [ ]* 7.12 Escribir `booking_invitations_prop_12.sql`
    - **Property 12: El aviso de superposición coincide con la superposición de intervalos**
    - **Validates: Requirements 12.1, 12.2, 12.3**

  - [ ]* 7.13 Escribir `booking_invitations_prop_13.sql`
    - **Property 13: Las invitaciones no tocan pago, precio ni notificaciones**
    - **Validates: Requirements 8.6, 9.4**

  - [ ]* 7.14 Escribir `booking_invitations_concurrency.ps1`
    - Dos sesiones `psql` con `Start-Job`: una acepta el último lugar y espera con `pg_sleep(5)` antes del `COMMIT`; la otra intenta aceptar a otro invitado; verificar que exactamente una aceptó y que `1 + count(ACCEPTED) = capacity`
    - Se corre a mano contra una base local
    - _Requirements: 5.4_

  - [ ]* 7.15 Escribir `booking_invitations_prop_18.sql`
    - **Property 18: Las reservas impagas no permiten invitar, aceptar ni ver o generar el link**
    - Sobre reservas únicas `CONFIRMED` + `PENDING` de pago: invitar, obtener, regenerar y revocar fallan con "Pagá la reserva para poder invitar jugadores"; aceptar y consultar por token fallan o devuelven `{ "available": false }`; no se crea ninguna fila ni link; al pasar la reserva a `PAID` las mismas operaciones funcionan
    - **Validates: Requirements 1.10, 2.7, 3.11, 6.8, 10.3**

- [x] 8. Documentación y verificación final
  - [x] 8.1 Documentar las invitaciones en `.kiro/steering/negocio.md`
    - Agregar una sección "Invitaciones a reservas" con las reglas: solo reservas únicas pagadas, link único reutilizable que se puede regenerar, cupo (el titular cuenta como un lugar), estado SALIÓ y reinvitación, revocación por cancelación con punto azul, visibilidad solo de nombres, ausencia de emails y de `notifications`, y borrado de invitaciones al anonimizar la cuenta
    - Registrar la migración 114 y los nombres de las RPC creadas (`booking_invitations_owner`, `invite_booking_by_email`, `get_booking_invite_link`, `regenerate_booking_invite_link`, `revoke_booking_invitation`, `my_booking_invitations`, `booking_invitation_detail`, `accept_booking_invitation`, `decline_booking_invitation`, `leave_booking_invitation`, `booking_invitation_by_token`, `accept_invitation_by_token`, `decline_invitation_by_token`, `my_booking_invitations_unseen`, `mark_booking_invitations_seen`, `admin_booking_guests`)
    - Anotar sobre `/terminos`: si no se agregó una mención de invitaciones, dejar escrito que queda como supuesto a confirmar con el área legal
    - Texto en español rioplatense con voseo
    - _Requirements: 14.1, 14.2, 14.3_

  - [x] 8.2 Revisar voseo y mensajes de error
    - Buscar en los archivos nuevos y modificados, incluido `negocio.md`, `tienes|puedes|quieres|necesitas|deseas|debes|Haz |Ve a |Ingresa |Selecciona |Elige |Confirma |Revisa |Intenta |Escribe |Usa |Busca |Crea |Gestiona` y corregir lo que le hable a la persona
    - Si algún mensaje de la base queda en inglés al pasar por `translateError`, agregar la regla a `lib/error-messages.ts`
    - _Requirements: 13.1, 13.2_

  - [x] 8.3 Correr `npx vitest --run` y `npx next build` en `frontend` y corregir lo que falle
    - _Requirements: 13.1, 13.2, 13.3_

- [x] 9. Final checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 10. Invitar por email solo a usuarios registrados
  - [x] 10.1 Crear la migración `supabase/migrations/115_invite_registered_only.sql`
    - `CREATE OR REPLACE FUNCTION invite_booking_by_email` con el mismo contrato y los mismos chequeos de la 114, más el rechazo `IV016` con el mensaje exacto "Esa persona no está registrada en SportBooking. Compartile el link por WhatsApp para que se registre" cuando no hay cuenta con `lower(email)` igual al email normalizado
    - El rechazo va después de validar formato (`IV007`) y autoinvitación (`IV008`), y antes de buscar duplicados o escribir; no se guarda ninguna fila
    - Al insertar o reactivar, `invitee_user_id` queda completo con la cuenta encontrada; la respuesta sigue siendo `{ id }` sin nombre ni datos de la cuenta
    - Sin cambiar permisos: conservar `SECURITY DEFINER`, `SET search_path = public`, `REVOKE` a `PUBLIC` y `anon`, `GRANT EXECUTE` a `authenticated`; no tocar `invitation_find_mine`
    - Mensaje en español con voseo
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.9, 11.3, 11.4, 13.1_

  - [x] 10.2 Mostrar el mensaje nuevo en la interfaz
    - Agregar el texto exacto a `INVITATION_MESSAGES` en `frontend/src/lib/invitations.ts`
    - En `InvitationsSection` mostrar el error bajo el campo del email (el texto llega del servidor; no duplicar la lógica en el cliente)
    - _Requirements: 1.3, 1.4, 13.1, 13.2_

  - [x] 10.3 Actualizar `.kiro/steering/negocio.md`
    - En "Invitaciones a reservas": el email solo sirve para personas ya registradas, quien no está registrado se suma únicamente por el link, se acepta que el titular sepa si un email tiene cuenta (sin nombre ni otros datos) y se registra la migración 115
    - Quitar de la sección la regla de invitaciones pendientes por email sin cuenta y de vinculación al registrarse
    - Texto en español rioplatense con voseo
    - _Requirements: 1.3, 1.4, 1.9, 14.1, 14.2_

  - [x] 10.4 Verificar con `npx vitest --run` y `npx next build` en `frontend`
    - Corregir lo que falle; las pruebas existentes de invitaciones deben seguir pasando
    - _Requirements: 13.1, 13.2_

- [x] 11. Rediseño visual de las pantallas de invitación
  - [x] 11.1 Crear el componente compartido y rediseñar la pantalla del link
    - Crear `frontend/src/components/invitations/invitation-card.tsx`: tarjeta de reserva con portada (`MediaImage`, que muestra el fondo SVG por defecto si falta la foto), fecha destacada, hora, lugar (cancha y complejo), organizador y cupo con barra de progreso
    - El organizador se muestra solo con **iniciales** dentro de un círculo; sin foto, sin email y sin ningún dato privado
    - Cupo: "lugares ocupados sobre cupo" con barra de progreso; si `capacity` es nula, sin barra; sin datos nuevos respecto de lo que ya devuelven las RPC
    - Fecha y hora con `formatDateShortAr`, `formatTimeAr` y `formatClock` de `lib/datetime.ts`; nunca armar fechas a mano
    - Estilo según `.kiro/steering/diseno.md`: colores por tokens (`bg-content1`, `text-foreground`, `text-default-500`), tarjeta plana con borde `divider` y sin sombra, componentes HeroUI, íconos Heroicons outline con `aria-hidden="true"`, sin animaciones llamativas
    - Rediseñar `frontend/src/app/(client)/invitacion/[token]/page.tsx` usando `InvitationCard` en los estados: sin sesión, no disponible, propia reserva, abierta, aceptada, rechazada, salió y revocada
    - Conservar **sin cambios** los textos exactos de `requirements.md` ("Este link ya no está disponible", "Esta es tu propia reserva", "Saliste de este turno", "Pedile al organizador que te invite de nuevo", "No quedan lugares disponibles", "El turno ya empezó") y la lógica actual: sin sesión no se llama a la base ni se muestran datos de la reserva (solo enlaces de iniciar sesión o registrarse con `withNext`), SALIÓ sin botón Aceptar, propia reserva sin Aceptar
    - No mostrar precio, pago, emails ni avatares privados
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, 3.9, 3.10, 3.11, 7.1, 7.2, 7.3, 10.5, 11.5, 11.6, 13.1_

  - [x] 11.2 Aplicar el componente al detalle del invitado y a la pestaña Invitaciones
    - Usar `InvitationCard` en `frontend/src/app/(client)/bookings/invitaciones/[id]/page.tsx`, manteniendo solo lectura, la lista de aceptados únicamente si el estado propio es `ACCEPTED` (solo nombre y apellido) y las acciones según las banderas `canAccept`, `canDecline` y `canLeave`
    - Una invitación revocada por cancelación muestra "Reserva cancelada" con cancha, fecha y hora, sin lista de aceptados
    - Ajustar las tarjetas de `frontend/src/components/invitations/my-invitations-tab.tsx` para que sean coherentes con `InvitationCard` (misma fecha destacada, hora, lugar, organizador con iniciales y cupo), conservando los tres bloques de `groupInvitations`, el aviso "Ya tenés otro turno a esa hora" sin deshabilitar "Aceptar", la llamada única a `useMarkInvitationsSeen(fetchedAt)` y el chip de estado con `variant="flat"`
    - Sin precio, pago, emails ni avatares privados; sin cambiar textos ya definidos en `requirements.md`
    - _Requirements: 3.10, 4.1, 4.2, 4.3, 4.4, 4.6, 4.7, 7.1, 7.2, 7.3, 8.3, 8.4, 9.2, 10.5, 12.1, 12.2, 13.1_

  - [x] 11.3 Verificar tests y build
    - Correr `npx vitest --run` y `npx next build` en `frontend` y corregir lo que falle
    - Las pruebas existentes de invitaciones (`invitation-link-page.test.tsx`, `my-invitations-tab.test.tsx`, `invitations-section.test.tsx`, `nav-dot.test.tsx`) deben seguir pasando sin cambiar sus textos esperados
    - Revisar el voseo en los archivos tocados con la búsqueda de `diseno.md`
    - _Requirements: 13.1, 13.2, 13.3_

- [x] 12. Foto, deporte y cupo en la tarjeta de invitación
  - [x] 12.1 Crear la migración `supabase/migrations/116_invitation_card_data.sql`
    - `CREATE OR REPLACE FUNCTION public.invitation_payload` agregando `imageUrl` (`facilities.image_url`), `sportName` (`sports.name`), `capacity` (`facilities.capacity`) y `occupied` (1 + invitaciones `ACCEPTED`), sin tocar nada más de la función
    - Sin cambiar permisos (no hay `GRANT` ni `REVOKE`; `anon` sigue sin ejecutar)
    - Seguir sin devolver precio, pago, emails ni ids de usuarios
    - Terminar con `NOTIFY pgrst, 'reload schema';`
    - _Requirements: 3.2, 11.5, 11.6_

  - [x] 12.2 Mostrar foto, deporte y cupo en el frontend
    - Agregar `imageUrl`, `sportName`, `capacity` y `occupied` a los tipos de `frontend/src/lib/invitations.ts`
    - En `InvitationCard` usar `imageUrl` en la portada vía `MediaImage` (fondo por defecto si es nulo) y mostrar el deporte en el chip o subtítulo
    - Barra de cupo con `capacity` y `occupied` en la pantalla del link, el detalle del invitado y las tarjetas de la pestaña Invitaciones donde corresponda; sin `capacity`, sin barra
    - Conservar los textos exactos de `requirements.md` y no mostrar precio, pago, emails ni avatares privados
    - _Requirements: 3.2, 4.6, 11.6_

  - [x] 12.3 Actualizar `.kiro/steering/negocio.md`
    - En "Invitaciones a reservas" agregar que se muestran foto de la cancha, deporte, capacidad y lugares ocupados, y que siguen prohibidos precio, pago, emails e ids de usuarios
    - Mencionar la migración 116
    - _Requirements: 11.6_

  - [x] 12.4 Verificar con `npx vitest --run` y `npx next build` en `frontend`
    - Corregir lo que falle; las pruebas existentes de invitaciones deben seguir pasando
    - Revisar el voseo en los archivos tocados con la búsqueda de `diseno.md`
    - _Requirements: 13.1, 13.2, 13.3_

## Notes

- Las tareas marcadas con `*` son opcionales (pruebas) y se pueden saltear para un MVP más rápido.
- **La migración 114 se aplica a producción solo con confirmación explícita del usuario.** Hasta entonces se prueba contra una base local.
- Las referencias a los requisitos 10 usan la numeración vigente: 10.3 (aceptar en reserva cancelada o impaga), 10.4 (hora del servidor) y 10.5 (formatos de `lib/datetime.ts`).
- Antes de publicar, verificar en Supabase Auth: que `/login` con cualquier query (`/login?next=...`) esté en "Redirect URLs" y que "Confirm email" esté activo (el vínculo de invitaciones por email supone que el email está confirmado).
- Las pruebas SQL y el script de concurrencia se corren a mano con `psql "$DB_URL" -v ON_ERROR_STOP=1 -f …`; no forman parte de `npm test`.
- Las propiedades SQL van en un archivo por propiedad (`booking_invitations_prop_NN.sql`) en lugar de un único `booking_invitations_properties.sql`, para poder ejecutarlas en paralelo sin editar el mismo archivo.
- Las tareas que tocan el mismo archivo están en olas distintas: `114_booking_invitations.sql` (1.1 a 1.5), `lib/invitations.test.ts` (2.5 a 2.8), `bookings/[id]/page.tsx` (5.2), `bookings/page.tsx` (5.4), `navbar.tsx` y `mobile-drawer.tsx` (5.7), login (5.8), registro (5.9) y `negocio.md` (8.1, antes de la revisión de voseo 8.2).
- Al terminar: commit y push a `origin` y `sportarg`, y confirmar con `git rev-parse HEAD origin/main sportarg/main` que los tres commits son iguales.
- Este workflow solo genera los documentos de planificación; no implementa la funcionalidad.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "2.1", "2.2", "2.3", "2.4"] },
    { "id": 1, "tasks": ["1.2", "2.5", "2.9", "2.10", "4.1"] },
    { "id": 2, "tasks": ["1.3", "2.6", "4.2"] },
    { "id": 3, "tasks": ["1.4", "2.7", "5.1", "5.3", "5.5", "5.6", "5.7", "5.8", "5.9", "5.10"] },
    { "id": 4, "tasks": ["1.5", "2.8", "5.2", "5.4", "5.11", "5.12", "5.13", "5.14"] },
    { "id": 5, "tasks": ["7.1", "7.2", "7.3", "7.4", "7.5", "7.6", "7.7", "7.8", "7.9", "7.10", "7.11", "7.12", "7.13", "7.14", "7.15", "8.1"] },
    { "id": 6, "tasks": ["8.2"] },
    { "id": 7, "tasks": ["8.3", "10.1"] },
    { "id": 8, "tasks": ["10.2", "10.3"] },
    { "id": 9, "tasks": ["10.4", "11.1"] },
    { "id": 10, "tasks": ["11.2"] },
    { "id": 11, "tasks": ["11.3", "12.1"] },
    { "id": 12, "tasks": ["12.2"] },
    { "id": 13, "tasks": ["12.3"] },
    { "id": 14, "tasks": ["12.4"] }
  ]
}
```
