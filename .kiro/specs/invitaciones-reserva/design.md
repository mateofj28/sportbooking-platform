# Design Document

## Overview

El titular de una reserva única y pagada de cancha invita jugadores desde `/bookings/[id]`, por email o con un link `/invitacion/<token>` para WhatsApp. El email solo sirve para personas ya registradas en SportBooking; quien no tiene cuenta se suma únicamente por el link (migración 115, `IV016`). Los invitados aceptan o rechazan desde el link o desde la pestaña "Invitaciones" de "Mis reservas". Aceptar ocupa un lugar de la cancha (`facilities.capacity`); el titular cuenta como un lugar. El pago y la cancelación de la reserva no cambian. Una reserva pendiente de pago no admite invitar, aceptar ni ver o crear el link: la sección se muestra deshabilitada con "Pagá la reserva para poder invitar jugadores". Por eso no existen invitaciones en reservas impagas.

Decisiones de fondo, todas ancladas en patrones que ya existen en el repo:

- **Todo el acceso pasa por RPC `security definer`** con `SET search_path = public` (como `my_school_feed`, `mark_trainer_notes_seen`). Las tablas nuevas tienen RLS activo, sin políticas y sin privilegios para `anon` ni `authenticated`. No se toca el RLS de `bookings` ni se agregan columnas a `bookings` (un `UPDATE` ahí dispararía `availability_changed` y `guard_booking_payment`).
- **El cupo lo garantiza un trigger** sobre `booking_invitations` que bloquea la fila de la reserva (`FOR UPDATE`) y cuenta aceptados. Es el mismo patrón de `class_take_spot` (074: `SELECT capacity … FOR UPDATE` y después `count`). Como el trigger es el único punto donde se decide el cupo, ningún RPC presente o futuro puede saltárselo.
- **La revocación por cancelación es un trigger `AFTER UPDATE OF status ON bookings`**, igual que `credit_venue_on_complete` (043). Cubre `cancel_booking` y la cancelación de un admin sin tocar esas rutas. El cron de cancelación por impago (`cron-cancel-unpaid`) ya no afecta invitaciones, porque las reservas impagas no tienen invitaciones; el trigger sigue siendo el único mecanismo de revocación por cancelación.
- **Todos los plazos usan `server_now()`** (061, `clock_timestamp()`) y la interfaz usa banderas calculadas por la RPC (`canInvite`, `canAccept`, `canLeave`), no el reloj del navegador.
- **Sin cron, sin emails, sin `notifications`.** VENCIDA se deriva por consulta. El único aviso es el punto azul.
- Migración única: `supabase/migrations/114_booking_invitations.sql`.

## Architecture

```mermaid
flowchart LR
  subgraph Cliente[Next.js, vista de cliente]
    D[/bookings/id<br/>InvitationsSection/]
    T[/bookings?tab=invitaciones<br/>MyInvitationsTab/]
    V[/bookings/invitaciones/id<br/>detalle de solo lectura/]
    L[/invitacion/token<br/>InvitationLinkPage/]
    N[Navbar y MobileDrawer<br/>punto azul en Mis reservas]
    P[/dashboard/bookings/id<br/>Jugadores confirmados/]
  end
  H[hooks/use-invitations.ts<br/>callRpc + toAppError]
  subgraph DB[Postgres]
    R[RPC security definer]
    TB[(booking_invitations<br/>booking_invite_links<br/>booking_invitations_seen)]
    G1{{trigger cupo<br/>FOR UPDATE bookings}}
    G2{{trigger revocar<br/>AFTER UPDATE OF status}}
    B[(bookings)]
  end
  D & T & V & L & N & P --> H --> R --> TB
  R -. bloquea fila .-> B
  TB --- G1
  B --- G2 --> TB
```

### Flujo de aceptación desde el link

```mermaid
sequenceDiagram
  actor J as Invitado
  participant UI as /invitacion/token
  participant A as Supabase Auth
  participant DB as RPC
  J->>UI: abre el link
  UI->>A: ¿hay sesión? (auth-store)
  alt sin sesión
    UI-->>J: Iniciar sesión / Registrarme (?next=/invitacion/token)
    J->>A: login o registro + confirmación de email
    A-->>UI: vuelve a /login?next=... y redirige a /invitacion/token
  end
  UI->>DB: booking_invitation_by_token(token)
  DB-->>UI: datos mínimos + estado propio + banderas
  J->>UI: Aceptar
  UI->>DB: accept_invitation_by_token(token)
  DB->>DB: bloquea bookings (FOR UPDATE), valida, UPSERT ACCEPTED
  DB->>DB: trigger de cupo (cuenta aceptados)
  DB-->>UI: ok o "No quedan lugares disponibles"
```

### Máquina de estados de una invitación

```mermaid
stateDiagram-v2
  [*] --> PENDING: titular invita por email a un usuario registrado
  [*] --> ACCEPTED: acepta desde el link
  [*] --> DECLINED: rechaza desde el link
  PENDING --> ACCEPTED: acepta (hay lugar)
  PENDING --> DECLINED: rechaza
  PENDING --> REVOKED: titular revoca o se cancela la reserva
  DECLINED --> ACCEPTED: acepta de nuevo (4.7)
  ACCEPTED --> LEFT: el invitado sale
  ACCEPTED --> REVOKED: titular revoca o se cancela la reserva
  DECLINED --> PENDING: titular vuelve a invitar por email
  LEFT --> PENDING: titular vuelve a invitar por email
  REVOKED --> PENDING: solo si fue OWNER y el titular vuelve a invitar
```

`LEFT` no tiene transición propia hacia `ACCEPTED`: quien salió no puede volver a aceptar ni desde la app ni desde el link ("Pedile al organizador que te invite de nuevo"); solo el titular puede reinvitar (`LEFT → PENDING`). Como invitar exige reserva pagada, ninguna invitación se crea ni se acepta sobre una reserva impaga.

`EXPIRED` (VENCIDA) no es un estado guardado: es `PENDING` con `start_datetime <= server_now()`. `REVOKED` con motivo `BOOKING_CANCELLED` es terminal (la reserva cancelada no es elegible).

## Decisiones de diseño

### D1. Revocar al cancelar: trigger `AFTER UPDATE OF status ON bookings`

**Alternativas.** (a) Llamar a la revocación desde `cancel_booking`; (b) llamarla también desde la cancelación de admin y desde cualquier otro proceso que cancele; (c) trigger.

**Elección: (c).** Las cancelaciones no pasan todas por `cancel_booking` (la de un administrador y cualquier `UPDATE bookings SET status='CANCELLED'` futuro entran por otro camino), así que (a) deja huecos. (b) obliga a mantener varios llamadores y cualquier cancelación futura que se olvide de llamar deja invitados aceptados en una reserva muerta. El cron `cron-cancel-unpaid` ya no cuenta: solo cancela reservas impagas, que no tienen invitaciones. El trigger cubre `cancel_booking` y la cancelación de admin y es el único mecanismo. El trigger corre dentro de la misma transacción del `UPDATE` (cumple 8.1) y ya hay precedente (`credit_venue_on_complete`).

```sql
CREATE TRIGGER bookings_revoke_invitations
  AFTER UPDATE OF status ON public.bookings
  FOR EACH ROW
  WHEN (NEW.status = 'CANCELLED' AND OLD.status IS DISTINCT FROM 'CANCELLED')
  EXECUTE FUNCTION public.revoke_invitations_on_cancel();
```

La función (`SECURITY DEFINER`) hace dos sentencias simples y no puede fallar por datos del usuario, porque una excepción ahí bloquearía cancelar una reserva:

```sql
UPDATE public.booking_invitations
   SET status = 'REVOKED', revoked_reason = 'BOOKING_CANCELLED',
       notified_at = clock_timestamp(), updated_at = now()
 WHERE booking_id = NEW.id AND status IN ('PENDING', 'ACCEPTED');
DELETE FROM public.booking_invite_links WHERE booking_id = NEW.id;
```

Carrera aceptar vs. cancelar: ambos bloquean primero la fila de `bookings` (`cancel_booking` ya hace `SELECT … FOR UPDATE`; el `UPDATE` directo la bloquea al escribir). Si gana el aceptar, el trigger de cancelación lo revoca después; si gana la cancelación, el aceptar ve `status <> 'CONFIRMED'`. Orden de bloqueo único (reserva, luego invitaciones): no hay deadlock.

### D2. Vincular invitaciones por email: coincidencia al consultar, sin trigger

**Cambio de decisión:** invitar por email solo es posible para usuarios registrados. `invite_booking_by_email` busca la cuenta por email exacto; si no existe, rechaza con `IV016` y no guarda nada. Por eso no hay invitaciones pendientes de emails sin cuenta y no hace falta vincular al registrarse. Las filas de email se crean con `invitee_user_id` ya completo y con `invitee_email` guardado. La coincidencia por email al consultar (`invitation_find_mine`) se mantiene porque sirve para reclamar la fila si cambia el usuario (por ejemplo, un cambio de email de la cuenta). Quien no está registrado solo puede sumarse por el link, registrándose desde ahí.

**Alternativas.** (a) Trigger en `handle_new_user` que escriba `invitee_user_id`; (b) trigger también en `sync_profile_email`; (c) coincidir por email al consultar y "reclamar" la fila cuando el usuario responde.

**Elección: (c).**

- `handle_new_user` ya fue reescrito cuatro veces (002, 008, 010, 015) y si falla se rompe el registro. No conviene meterle lógica nueva.
- Con (a) el vínculo se hace cuando todavía no se confirmó el email. Con (c) solo ve la invitación quien ya inició sesión, y para eso Supabase exige email confirmado.
- Con (a) hay que repetir la lógica cuando el usuario cambia de email (040). Con (c) el cambio se resuelve solo, porque se compara con `profiles.email` vigente.
- Menos escrituras: no hay `UPDATE` masivo al registrarse.

La coincidencia usa `lower(profiles.email)` del usuario que consulta (`profiles.email` está sincronizado con Auth por 010 y 040). Una fila "sin reclamar" es `invitee_user_id IS NULL AND invitee_email = <mi email>`. Al aceptar o rechazar, la fila se **reclama** (`invitee_user_id = auth.uid()`). Todas las operaciones que escriben invitaciones de una reserva bloquean antes la fila de la reserva, así que dos reclamos no se pisan.

Para que nunca existan dos filas de la misma persona en una reserva (una por email y otra por usuario), cada RPC que crea o reactiva una fila busca primero `invitee_user_id = U OR invitee_email = <email de U>` y reutiliza lo que encuentre. Los dos índices únicos parciales son la red de seguridad.

**Supuesto de seguridad:** "Confirm email" está activo en Supabase Auth (el registro ya muestra "revisá tu email" y `emailRedirectTo` apunta a `/login`). Si se desactivara, alguien podría registrarse con el email ajeno y ver las invitaciones que se hagan a ese email mientras exista la cuenta. Queda anotado en Riesgos.

**Nota de privacidad (IV016).** El rechazo "Esa persona no está registrada…" le revela al titular si un email tiene cuenta. Se acepta por decisión del dueño del producto. Se mitiga porque el titular solo puede probar emails sobre una reserva propia, pagada y sin empezar (cualquier otro caso falla antes con `IV001`, `IV002` o `IV013`), la respuesta solo dice si hay cuenta (nunca nombre ni otros datos) y la búsqueda es por email exacto, sin listados. La comprobación va después de validar el formato y la autoinvitación, para que un email mal escrito o el propio no sondeen nada. El tope de 50 invitaciones no frena los intentos fallidos; si hiciera falta, se agregaría un límite de intentos por usuario en una etapa posterior.

### D3. VENCIDA derivada por consulta

No hay cron ni columna. Una función `STABLE` define el estado efectivo y todas las RPC la usan:

```sql
CREATE FUNCTION public.invitation_effective_status(p_status text, p_start timestamptz)
RETURNS text LANGUAGE sql STABLE AS $$
  SELECT CASE WHEN p_status = 'PENDING' AND p_start <= public.server_now() THEN 'EXPIRED' ELSE p_status END
$$;
```

Las `ACCEPTED` de turnos pasados se conservan y la RPC devuelve `readOnly = true` cuando `start_datetime <= server_now()`. Ventajas: sin job que pueda fallar o correr tarde, y el estado es correcto al instante en que empieza el turno. Costo: no se puede filtrar por "vencida" con un índice, pero la lista de un usuario es chica (se limita a las últimas 100 por inicio descendente).

### D4. Punto azul: marca de última revisión por usuario

Se reutiliza el patrón de `school_feed_seen` (090) y `student_seen_at` (104), con la variante de la tabla por usuario porque acá las filas no pertenecen a un único destinatario antes de ser reclamadas.

- `booking_invitations.notified_at timestamptz`: instante del último evento que el usuario debe ver. Se actualiza **solo** cuando (1) se crea la invitación, (2) se reactiva a `PENDING`, (3) pasa a `REVOKED` por cualquier causa. **Aceptar, rechazar y salir no lo tocan** (9.3).
- `booking_invitations_seen(user_id pk, seen_at)`: última vez que el usuario abrió la pestaña.
- `my_booking_invitations_unseen() → boolean`: existe una fila visible para mí con `notified_at > coalesce(seen_at, '-infinity')` y (`PENDING` con turno futuro, o `REVOKED`).
- `mark_booking_invitations_seen(p_up_to timestamptz)`: `seen_at = greatest(seen_at, least(coalesce(p_up_to, server_now()), server_now()))`. La lista devuelve `fetchedAt` (hora del servidor) y la pantalla manda ese valor, de modo que una invitación que llega entre la lectura y el "visto" no se apaga sin haberse mostrado. `greatest` hace la operación idempotente y monótona. Queda una ventana de milisegundos (transacción de invitar abierta mientras se marca); se acepta porque la fila igual está en la lista la próxima vez.

En la interfaz: `NavContext.invitations?: boolean` y `dot: "invitations"` en la sección `reservas` de `lib/navigation.ts`. El drawer ya dibuja el punto de cualquier sección con `dot`. El menú del avatar de escritorio tiene "Mis Reservas" escrito a mano; se le pasa `dot={!!navCtx.invitations}`. El botón de menú del celular suma `navCtx.invitations` a su condición. El hook usa `staleTime: 60_000` como `useMyTrainerNotesUnseen`.

### D5. Sin paginación

`my_booking_invitations` devuelve las últimas 100 filas del usuario (orden `start_datetime DESC`) en un solo `json`. La pestaña muestra todo agrupado, así que no hay "página siguiente" que pedir. El detalle con la lista de aceptados va en otra RPC (`booking_invitation_detail`) para no hacer una subconsulta por fila.

### D6. Link: tabla separada, token de 244 bits, ninguna RPC para `anon`

- **Tabla `booking_invite_links(booking_id pk, token unique)`** en lugar de una columna de `bookings` (por los triggers de `bookings`). La clave primaria por reserva garantiza "un solo link activo". Regenerar es `UPDATE token`. Cancelar la reserva borra la fila.
- **Token:** `replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')`, 64 caracteres hex. Cada UUID v4 aporta 122 bits aleatorios, así que son 244 bits (el requisito pide al menos 128). `gen_random_uuid()` es del núcleo de Postgres, sin depender de `pgcrypto` ni del esquema `extensions`. No deriva de ningún dato de la reserva.
- **Se guarda en claro**, no hasheado, porque el titular tiene que poder volver a ver y compartir el mismo link. Con RLS cerrado y sin privilegios para `anon`/`authenticated`, solo lo leen las RPC.
- **`anon` no tiene ninguna RPC de invitaciones, ni siquiera la consulta del link** (11.4, 11.5). Sin sesión no se muestra ningún dato de la reserva ni el estado del link (3.1): la página ofrece solo "Iniciá sesión" o "Registrate", sin llamar a la base, y vuelve a la misma página al terminar. Así nadie puede sondear si un token existe. Costo: quien abre un link vencido o impago sin cuenta recién lo descubre al entrar con sesión. Es un trade-off aceptable.
- **El token viaja en el path.** `app/(client)/invitacion/layout.tsx` exporta `metadata = { referrer: "no-referrer", robots: { index: false } }` para que no salga en el header `Referer` ni se indexe.
- La página valida el formato (`/^[0-9a-f]{64}$/`) antes de llamar a la base; si no coincide, muestra directamente "Este link ya no está disponible".

### D7. Volver a la misma página tras autenticarse

No hay `middleware.ts`: los guards son `useEffect` por pantalla (`router.replace("/login")`). Se agrega un parámetro `next`:

- `lib/redirect.ts` → `safeNextPath(raw)`: acepta solo rutas internas (empieza con `/`, no con `//` ni `/\`, sin esquema, sin saltos de línea, máx. 300 caracteres). Evita open redirect.
- `login/page.tsx`: en `onSuccess`, `const next = safeNextPath(new URLSearchParams(window.location.search).get("next"))`; si hay `next` navega ahí (aunque sea admin: la invitación es vista de cliente); si no, el comportamiento actual. Se lee `window.location.search` y no `useSearchParams` para no exigir `Suspense` (es el patrón de `bookings/page.tsx` con `?tab=`).
- `register/page.tsx`: `emailRedirectTo` pasa de `${origin}/login` a `${origin}/login?next=<encoded>` y el link "Iniciá sesión" conserva `next`. `use-auth.ts` recibe `next` opcional en `RegisterData`. Hay que agregar `/login` con cualquier query a la lista de "Redirect URLs" de Supabase Auth (ya admite el comodín del sitio; se verifica).
- La página `/invitacion/<token>` arma los links con `withNext("/login", "/invitacion/<token>")`.

## Components and Interfaces

### Migración `114_booking_invitations.sql`

**Tablas**

```sql
CREATE TABLE public.booking_invitations (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id      uuid NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
  invitee_email   text,                                  -- normalizado; null en las de link
  invitee_user_id uuid REFERENCES public.profiles(id),   -- null hasta que la persona responde (email)
  source          text NOT NULL CHECK (source IN ('EMAIL', 'LINK')),
  status          text NOT NULL DEFAULT 'PENDING'
                  CHECK (status IN ('PENDING','ACCEPTED','DECLINED','LEFT','REVOKED')),
  revoked_reason  text CHECK (revoked_reason IN ('OWNER', 'BOOKING_CANCELLED')),
  notified_at     timestamptz NOT NULL DEFAULT clock_timestamp(),
  responded_at    timestamptz,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT inv_has_target   CHECK (invitee_email IS NOT NULL OR invitee_user_id IS NOT NULL),
  CONSTRAINT inv_email_norm   CHECK (invitee_email IS NULL OR invitee_email = lower(btrim(invitee_email))),
  CONSTRAINT inv_link_has_user CHECK (source = 'EMAIL' OR invitee_user_id IS NOT NULL),
  CONSTRAINT inv_revoked_pair CHECK ((status = 'REVOKED') = (revoked_reason IS NOT NULL))
);
CREATE UNIQUE INDEX booking_invitations_booking_email_uq ON public.booking_invitations (booking_id, invitee_email) WHERE invitee_email IS NOT NULL;
CREATE UNIQUE INDEX booking_invitations_booking_user_uq  ON public.booking_invitations (booking_id, invitee_user_id) WHERE invitee_user_id IS NOT NULL;
CREATE INDEX booking_invitations_user_idx  ON public.booking_invitations (invitee_user_id) WHERE invitee_user_id IS NOT NULL;
CREATE INDEX booking_invitations_email_idx ON public.booking_invitations (invitee_email)   WHERE invitee_user_id IS NULL;
CREATE INDEX IF NOT EXISTS profiles_email_lower_idx ON public.profiles (lower(email));  -- invitar por email busca por email exacto

CREATE TABLE public.booking_invite_links (
  booking_id uuid PRIMARY KEY REFERENCES public.bookings(id) ON DELETE CASCADE,
  token      text NOT NULL UNIQUE CHECK (token ~ '^[0-9a-f]{64}$'),
  created_at timestamptz NOT NULL DEFAULT now(),
  rotated_at timestamptz
);

CREATE TABLE public.booking_invitations_seen (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  seen_at timestamptz NOT NULL
);

-- Las tres: RLS activo, sin políticas, sin privilegios directos
ALTER TABLE public.booking_invitations      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.booking_invite_links     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.booking_invitations_seen ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.booking_invitations, public.booking_invite_links, public.booking_invitations_seen FROM PUBLIC, anon, authenticated;
```

`updated_at` se mantiene con el `set_updated_at()` existente (002).

**Funciones internas** (`REVOKE ALL … FROM PUBLIC, anon, authenticated`):

| Función | Qué hace |
|---|---|
| `invitation_normalize_email(text)` `IMMUTABLE` | `lower(btrim(x))` |
| `invitation_email_ok(text)` `IMMUTABLE` | largo ≤ 254 y `^[^@\s]+@[^@\s]+\.[^@\s]+$` |
| `invitation_effective_status(text, timestamptz)` `STABLE` | D3 |
| `invitation_lock_booking(uuid)` | `SELECT * FROM bookings WHERE id = $1 FOR UPDATE`; devuelve la fila |
| `invitation_booking_state(bookings)` | `'CLOSED'` si no es `status='CONFIRMED' AND recurring_booking_id IS NULL AND start_datetime > server_now()`; `'UNPAID'` si cumple eso pero `payment_status <> 'PAID'`; `'OPEN'` en el resto |
| `invitation_booking_open(bookings)` | `invitation_booking_state(b) = 'OPEN'`, es decir, Reserva_Elegible: `status='CONFIRMED' AND payment_status='PAID' AND recurring_booking_id IS NULL AND start_datetime > server_now()` |
| `invitation_my_email()` | `lower(email)` de `profiles` para `auth.uid()` |
| `invitation_find_mine(uuid)` | fila de `booking_invitations` de esa reserva por `invitee_user_id = auth.uid()` o, si no está reclamada, por mi email |
| `invitation_overlap(uuid user, uuid booking)` | ver abajo |
| `invitation_accept_core(uuid booking, uuid user, text source)` | núcleo compartido de aceptar |

**Superposición (Requirement 12).** Intervalos semiabiertos, como instantes absolutos:

```sql
SELECT EXISTS (
  SELECT 1 FROM public.bookings x, public.bookings b
   WHERE b.id = p_booking AND x.id <> b.id AND x.status = 'CONFIRMED'
     AND x.start_datetime < b.end_datetime AND x.end_datetime > b.start_datetime
     AND (x.user_id = p_user OR EXISTS (
            SELECT 1 FROM public.booking_invitations i
             WHERE i.booking_id = x.id AND i.status = 'ACCEPTED' AND i.invitee_user_id = p_user)))
```

Dos turnos pegados (uno termina a las 20:00 y el otro empieza a las 20:00) no son superposición. No considera clases de entrenadores (no lo pide el requisito).

**Triggers**

```sql
-- Cupo (5.2 a 5.7). Único lugar donde se decide.
CREATE FUNCTION public.booking_invitations_capacity_guard() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_cap int; v_taken int;
BEGIN
  IF NEW.status <> 'ACCEPTED' OR (TG_OP = 'UPDATE' AND OLD.status = 'ACCEPTED') THEN RETURN NEW; END IF;
  SELECT f.capacity INTO v_cap
    FROM public.bookings b JOIN public.facilities f ON f.id = b.facility_id
   WHERE b.id = NEW.booking_id FOR UPDATE OF b;               -- serializa aceptaciones
  IF v_cap IS NULL THEN RETURN NEW; END IF;                   -- sin límite (5.5)
  SELECT 1 + count(*) INTO v_taken FROM public.booking_invitations
   WHERE booking_id = NEW.booking_id AND status = 'ACCEPTED' AND id <> NEW.id;   -- 1 = titular
  IF v_taken >= v_cap THEN
    RAISE EXCEPTION 'No quedan lugares disponibles' USING ERRCODE = 'IV003';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER booking_invitations_capacity BEFORE INSERT OR UPDATE OF status ON public.booking_invitations
  FOR EACH ROW EXECUTE FUNCTION public.booking_invitations_capacity_guard();
```

En `READ COMMITTED` el `count` de la segunda transacción corre después de esperar el bloqueo, con snapshot nuevo, y ve el aceptado de la primera. Si el administrador baja `capacity` por debajo de los ya aceptados, los existentes se conservan y no se aceptan más.

- `bookings_revoke_invitations` (D1).
- `booking_invitations_touch`: `BEFORE UPDATE`, `set_updated_at()`.
- `profiles_anonymize_invitations`: `AFTER UPDATE OF is_active ON profiles WHEN (OLD.is_active AND NOT NEW.is_active AND NEW.email LIKE '%@deleted.invalid')` borra las filas de esa persona (`invitee_user_id = NEW.id OR invitee_email = lower(OLD.email)`). Confirmado por los requisitos 11.9 y 11.10: se guardan emails de terceros que escribió el titular y `anonymize_account` (109) promete borrar los datos personales. El trigger se engancha al formato de email que ya fija 109, sin reescribir esa función. Al borrar las filas `ACCEPTED` de la cuenta anonimizada también **se liberan sus lugares** (el cupo cuenta filas `ACCEPTED`), y las demás filas de esa persona desaparecen sin dejar email ni nombre. El borrado no pasa por el trigger de cupo (solo actúa en `INSERT` o `UPDATE`).

**RPC públicas** (todas `SECURITY DEFINER SET search_path = public`, `REVOKE ALL … FROM PUBLIC, anon`, `GRANT EXECUTE … TO authenticated`; las que exigen sesión empiezan con `IF auth.uid() IS NULL THEN RAISE EXCEPTION 'No autorizado' USING ERRCODE = '42501'`):

| RPC | Quién | Qué devuelve / hace |
|---|---|---|
| `booking_invitations_owner(p_booking)` | titular | `{ capacity, occupied, canInvite, blockedReason: 'UNPAID'|'CLOSED'|null, link: token|null, invitations: [...] }`; no escribe. Con la reserva impaga devuelve `canInvite=false`, `blockedReason='UNPAID'` y `link=null`, para que la UI muestre la sección deshabilitada |
| `invite_booking_by_email(p_booking, p_email)` | titular | solo para usuarios registrados: crea o reactiva `PENDING` con `invitee_user_id` completo y devuelve `{ id }`; si el email no tiene cuenta falla con `IV016` y no escribe nada |
| `get_booking_invite_link(p_booking)` | titular | devuelve el token, creándolo si falta; con reserva impaga falla con `IV013` |
| `regenerate_booking_invite_link(p_booking)` | titular | rota el token |
| `revoke_booking_invitation(p_invitation)` | titular | `PENDING`/`ACCEPTED` → `REVOKED(OWNER)` |
| `my_booking_invitations()` | invitado | `{ fetchedAt, items }` (últimas 100) |
| `booking_invitation_detail(p_invitation)` | invitado | datos mínimos, banderas y, si está `ACCEPTED`, nombres |
| `accept_booking_invitation(p_invitation)` | invitado | `PENDING`/`DECLINED` → `ACCEPTED` |
| `decline_booking_invitation(p_invitation)` | invitado | `PENDING` → `DECLINED` |
| `leave_booking_invitation(p_invitation)` | invitado | `ACCEPTED` → `LEFT` |
| `booking_invitation_by_token(p_token)` | usuario con sesión | datos mínimos y estado propio, o `{ available: false }` |
| `accept_invitation_by_token(p_token)` | usuario con sesión | crea o actualiza a `ACCEPTED` |
| `decline_invitation_by_token(p_token)` | usuario con sesión | crea o actualiza a `DECLINED` |
| `my_booking_invitations_unseen()` | usuario | `boolean` |
| `mark_booking_invitations_seen(p_up_to)` | usuario | upsert de `seen_at` |
| `admin_booking_guests(p_booking)` | ADMIN, VENUE_ADMIN | `[{ name }]` de aceptados |

**Reglas de cada RPC**

- *Elegibilidad* (`invitation_booking_state`): invitar, obtener o regenerar el link, revocar y aceptar exigen `'OPEN'` (reserva única, `CONFIRMED`, `PAID`, sin empezar). Orden de chequeos en las RPC del titular: dueño (`IV001`, `'No tenés permiso para invitar a esta reserva'`), estado `'CLOSED'` (`IV002`, `'Ya no se puede invitar a esta reserva'`), estado `'UNPAID'` (`IV013`, `'Pagá la reserva para poder invitar jugadores'`, en invitar, obtener link, regenerar y revocar), formato de email (`IV007`), autoinvitación (`IV008`), **email sin cuenta** (`IV016`), duplicado, límite de 50 (`status <> 'REVOKED'`; cuenta cuando se inserta o se reactiva una `REVOKED`).
- *Invitar por email.* Normaliza; `target = profiles.id WHERE lower(email) = v_email`; si `target` es null, falla con `IV016` `'Esa persona no está registrada en SportBooking. Compartile el link por WhatsApp para que se registre'` antes de escribir nada (después de validar formato y autoinvitación; sin cambiar permisos de la función); si existe, busca fila con `invitee_email = v_email OR invitee_user_id = target`. Si existe en `PENDING`/`ACCEPTED` → `'Esa persona ya está invitada'`. Si existe en `DECLINED`/`LEFT`/`REVOKED(OWNER)` → `UPDATE` a `PENDING` (limpia `responded_at` y `revoked_reason`, `invitee_email = v_email`, `notified_at = clock_timestamp()`). Si no existe → `INSERT` con `source='EMAIL'`. Al insertar o reactivar, `invitee_user_id = target`. La respuesta es `{ id }`. La única información de cuenta que se revela es si el email está registrado (`IV016`; ver la nota de privacidad en D2), nunca nombre ni otros datos (1.9).
- *Invitado por id.* `WHERE id = p_invitation AND (invitee_user_id = auth.uid() OR (invitee_user_id IS NULL AND invitee_email = invitation_my_email()))`; si no hay fila → `'No encontramos esa invitación'` (4.5). Aceptar: bloquea reserva y chequea en este orden: reserva `CANCELLED` o con `payment_status = 'PENDING'` → `IV014` `'Esta reserva ya no está disponible'`; `start <= server_now()` → `IV004` `'El turno ya empezó'`; `REVOKED` → `IV012` `'Ya no podés sumarte a esta reserva'`; `LEFT` → `IV015` `'Pedile al organizador que te invite de nuevo'`; solo desde `PENDING`/`DECLINED`; reclama la fila (`invitee_user_id = auth.uid()`); el trigger decide el cupo. Salir: solo `ACCEPTED` y antes del inicio. Quien salió (`LEFT`) no puede volver a aceptar por sí mismo, ni por id ni por link; el titular puede reinvitarlo por email (`LEFT → PENDING`, 4.8) y desde ahí acepta de nuevo.
- *Por token.* `token → booking_id` en `booking_invite_links`. Si no existe, la reserva no es elegible (cancelada, impaga, de turno fijo o ya empezada), o el titular ya tiene 50 filas no revocadas y la persona no tiene fila: devuelve `{ "available": false }` o, en aceptar/rechazar, `IV010` `'Este link ya no está disponible'`. Es el **mismo** JSON/mensaje para token inexistente, regenerado, reserva cancelada, **impaga** o turno empezado (3.6, 3.7, 3.11): no se revela ni siquiera que la reserva existe. Como `get_booking_invite_link` rechaza las reservas impagas, normalmente no hay token en ellas. Si `b.user_id = auth.uid()` → `{ available: true, isOwner: true }` con los datos de su propia reserva y sin acciones (3.5). Fila propia `REVOKED` → `myStatus: 'REVOKED'` sin acciones. Fila propia `LEFT` → `{ available: true, myStatus: 'LEFT', canAccept: false, canDecline: false, canLeave: false }`: la pantalla muestra "Saliste de este turno" y "Pedile al organizador que te invite de nuevo", sin acciones (3.9); `accept_invitation_by_token` en ese estado falla con `IV015` (3.10). Aceptar por link usa `invitation_find_mine` para reutilizar la fila por email antes de insertar (D2).
- *Datos mínimos de respuesta* (11.5, 11.6): `facilityName`, `venueName`, `startDatetime`, `endDatetime`, `organizerName`, `freeSpots` (`null` si no hay límite), `imageUrl` (`facilities.image_url`, puede ser nulo), `sportName` (`sports.name`), `capacity` (`facilities.capacity`, `null` si no hay límite), `occupied` (1 + aceptados), `myStatus`, `invitationId`, `isOwner`, `canAccept`, `canDecline`, `canLeave`, `overlap`. Nunca precio, estado de pago, ids de usuarios ni emails.
- *`invitation_payload` (migración 116).* Es la función común que arma estos datos para `booking_invitation_by_token`, `booking_invitation_detail` y `my_booking_invitations`. La 116 la reemplaza con `CREATE OR REPLACE` y agrega `imageUrl` (join a `facilities`), `sportName` (join a `sports`), `capacity` y `occupied` (1 + invitaciones `ACCEPTED`). No cambia firma, permisos ni el resto de los campos. Son datos públicos de la cancha, por eso no violan 11.6.
- *Lista del titular.* Cada fila: `{ id, source, email (solo las de EMAIL), name, status, revokedReason, respondedAt }`. `name` solo si la fila está reclamada **y** `status <> 'PENDING'`: una invitación pendiente muestra solo el email que el titular escribió, sin el nombre de la cuenta (1.9). El nombre sale de `person_name(invitee_user_id)`.
- *Detalle del invitado.* `guests: [{ name, isOrganizer }]` solo si el estado propio es `ACCEPTED` (7.1, 7.2): titular más aceptados, solo nombre y apellido. Para cualquier otro estado `guests` es `null`.
- *`admin_booking_guests`.* `is_admin()` o (`get_my_role() = 'VENUE_ADMIN'` y `get_my_venue_id() IS NOT NULL` y la sede de la cancha de la reserva coincide). En cualquier otro caso devuelve `[]` (7.5, regla 2 de "edge cases críticos"). Solo nombres.
- Códigos de error propios (`IV016`, email sin cuenta, se suma en la migración 115): `IV001` permiso, `IV002` no elegible, `IV003` sin lugar, `IV004` turno empezado, `IV005` límite de 50, `IV006` duplicado, `IV007` email inválido, `IV008` autoinvitación, `IV009` invitación no encontrada, `IV010` link no disponible, `IV011` propia reserva, `IV012` revocada, `IV013` reserva impaga ("Pagá la reserva para poder invitar jugadores"), `IV014` reserva no disponible al aceptar (cancelada o impaga), `IV015` salió (debe ser reinvitado), `IV016` email sin cuenta ("Esa persona no está registrada en SportBooking. Compartile el link por WhatsApp para que se registre").

### Frontend

**Lib (funciones puras)**

| Archivo | Contenido |
|---|---|
| `lib/invitations.ts` | tipos (`InvitationStatus`, `EffectiveStatus`, `OwnerInvitation`, `MyInvitation`), `INVITATION_MAX = 50`, `normalizeEmail`, `isValidInviteEmail`, `isPlausibleToken`, `invitationUrl(origin, token)`, `invitationShareText`, `invitationStatusMeta(status, revokedReason, viewer)`, `groupInvitations(items)`, `placesLabel(occupied, capacity)`, `INVITATION_MESSAGES`, `INVITATION_FALLBACK`, `invitationErrorMessage(e)` |
| `lib/redirect.ts` | `safeNextPath(raw)`, `withNext(path, next)` |
| `lib/whatsapp.ts` | se suma `whatsappShareUrl(text)` → `https://wa.me/?text=<encoded>` (elige contacto o grupo; la existente exige teléfono) |
| `lib/navigation.ts` | `NavContext.invitations?: boolean`; `reservas` con `dot: "invitations"` |

```ts
// lib/invitations.ts (extracto)
export const INVITATION_MAX = 50;
export const normalizeEmail = (s: string) => s.trim().toLowerCase();
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
export const isValidInviteEmail = (s: string) => { const e = normalizeEmail(s); return e.length <= 254 && EMAIL_RE.test(e); };

export function invitationShareText(p: { facilityName: string; startDatetime: string; url: string }): string {
  return `¡Te invito a jugar! ${p.facilityName}, ${formatDateShortAr(p.startDatetime)} a las ${formatTimeAr(p.startDatetime)}. Sumate desde acá: ${p.url}`;
}

export const INVITATION_FALLBACK = "No pudimos completar la acción. Probá de nuevo";
export function invitationErrorMessage(e: unknown): string {
  return translateError(e, INVITATION_FALLBACK);   // los mensajes del catálogo ya están en español y pasan sin cambios
}
```

`INVITATION_MESSAGES` (catálogo único, espejo de los `RAISE EXCEPTION`): "Ingresá un email válido", "No podés invitarte a vos mismo", "Esa persona ya está invitada", "No tenés permiso para invitar a esta reserva", "Ya no se puede invitar a esta reserva", "Llegaste al máximo de 50 invitaciones por reserva", "No quedan lugares disponibles", "El turno ya empezó", "No encontramos esa invitación", "Este link ya no está disponible", "Esta es tu propia reserva", "Ya no podés sumarte a esta reserva", "Pagá la reserva para poder invitar jugadores", "Esta reserva ya no está disponible", "Pedile al organizador que te invite de nuevo", "Esa persona no está registrada en SportBooking. Compartile el link por WhatsApp para que se registre". `translateError` deja pasar los textos que no parecen inglés (`looksEnglish`), así que no hace falta una regla nueva; un test lo comprueba para cada mensaje del catálogo.

`groupInvitations` reparte cada ítem en exactamente un grupo: `pending` (`PENDING`), `accepted` (`ACCEPTED` y no `readOnly`), `history` (todo lo demás: `DECLINED`, `LEFT`, `REVOKED`, `EXPIRED` y aceptadas pasadas).

**Hooks** (`hooks/use-invitations.ts`; mismo estilo que `use-classes.ts`: `callRpc` + `throw toAppError(error, INVITATION_FALLBACK)`, clave `['invitations', …]`)

`useBookingInvitations(bookingId)`, `useInviteByEmail`, `useRevokeInvitation`, `useGetInviteLink`, `useRegenerateInviteLink`, `useMyInvitations`, `useInvitationDetail(id)`, `useAcceptInvitation`, `useDeclineInvitation`, `useLeaveInvitation`, `useInvitationByToken(token, enabled)`, `useAcceptByToken`, `useDeclineByToken`, `useInvitationsUnseen`, `useMarkInvitationsSeen`, `useAdminBookingGuests(bookingId)`. Toda mutación invalida `['invitations']`. `useCancelBooking` (use-bookings) suma `['invitations']` a `invalidateAll`.

**Pantallas y componentes**

| Pieza | Ubicación | Notas |
|---|---|---|
| `InvitationsSection` | `components/invitations/invitations-section.tsx`, montada en la columna izquierda de `bookings/[id]/page.tsx` | Solo si `!isRecurring` y `booking.userId === user.id` (6.4, 6.5). Muestra ocupados/cupo, formulario de email, link, lista con "Revocar". Con `canInvite=false` queda en solo lectura. Con `blockedReason='UNPAID'` se muestra la sección **deshabilitada** (formulario y botones de link inactivos, sin link) con el texto "Pagá la reserva para poder invitar jugadores" (6.7) |
| Link compartible | dentro de la sección | Primero "Crear link para compartir" (`get_booking_invite_link`); una vez que existe, `<a href={whatsappShareUrl(text)} target="_blank">` (síncrono, sin `window.open` tras un `await`, que el celular bloquea), "Copiar link" y "Generar uno nuevo" con confirmación. Que la vista no cree tokens: el token solo se crea al tocar el botón |
| `MyInvitationsTab` | `components/invitations/my-invitations-tab.tsx`, cuarta pestaña de `bookings/page.tsx` (`?tab=invitaciones`) | Tres bloques (`groupInvitations`). Al montarse y cargar, llama `useMarkInvitationsSeen(fetchedAt)` si el punto está encendido. La pestaña muestra el punto si `useInvitationsUnseen` |
| Detalle de invitado | `app/(client)/bookings/invitaciones/[id]/page.tsx` | Solo lectura, sin precio. Ruta estática, convive con `bookings/[id]` como ya lo hace `bookings/recurring/[id]` |
| `InvitationLinkPage` | `app/(client)/invitacion/[token]/page.tsx` + `layout.tsx` | Estados: sin sesión, no disponible, propia reserva, abierta (Aceptar/Rechazar), aceptada (Salir), rechazada, `LEFT` ("Saliste de este turno" + "Pedile al organizador que te invite de nuevo", sin acciones), `REVOKED`. Sin sesión no se muestra ningún dato ni estado del link. Un link de reserva impaga se ve igual que uno inexistente |
| Jugadores confirmados | `dashboard/bookings/[id]/page.tsx` | Tarjeta con nombres de `useAdminBookingGuests`; se oculta si la lista está vacía |
| Punto azul | `navbar.tsx`, `mobile-drawer.tsx` | `navCtx.invitations`, `aria-label="Tenés una invitación nueva"` |

Las acciones de cada pantalla se muestran según banderas de la RPC (`canAccept`, `canDecline`, `canLeave`, `canInvite`), calculadas con la hora del servidor (10.4). Fechas y horas con `formatDateTimeAr`, `formatDateShortAr`, `formatTimeAr`. Íconos de `@heroicons/react/24/outline`. Botones primario/secundario según `diseno.md`, sin `<input type="date|time">`.

### Documentación (`.kiro/steering/negocio.md`)

Al implementar la funcionalidad se agrega a `.kiro/steering/negocio.md` una sección "Invitaciones a reservas" (Requirement 14). Contiene:

- Las reglas: solo reservas únicas **pagadas** (una impaga no permite invitar, aceptar ni ver o generar el link), link único reutilizable, cupo (el titular cuenta como un lugar), estado SALIÓ (no vuelve a aceptar solo, el titular reinvita), revocación por cancelación con punto azul, visibilidad solo de nombres, ausencia de emails y de `notifications`, y borrado de invitaciones (con liberación de lugares) al anonimizar la cuenta.
- La migración `114_booking_invitations.sql` y la lista de RPC creadas (las de la tabla de "RPC públicas").
- El estado de `/terminos`: si se agregó una mención de invitaciones o, si no, que queda como supuesto a confirmar con el área legal.

## Data Models

```ts
export type InvitationStatus = "PENDING" | "ACCEPTED" | "DECLINED" | "LEFT" | "REVOKED";
export type EffectiveStatus = InvitationStatus | "EXPIRED";

export interface OwnerInvitation {
  id: string; source: "EMAIL" | "LINK";
  email: string | null;          // solo las de email; el que escribió el titular
  name: string | null;           // solo si respondió (status <> PENDING)
  status: EffectiveStatus; revokedReason: "OWNER" | "BOOKING_CANCELLED" | null;
  respondedAt: string | null;
}
export interface OwnerInvitationsData {
  capacity: number | null; occupied: number; canInvite: boolean;
  blockedReason: "UNPAID" | "CLOSED" | null;   // "UNPAID": sección deshabilitada con el texto de pago
  link: string | null;           // token activo o null
  invitations: OwnerInvitation[];
}
export interface MyInvitation {
  id: string; status: EffectiveStatus; revokedReason: "OWNER" | "BOOKING_CANCELLED" | null;
  facilityName: string; venueName: string; organizerName: string;
  startDatetime: string; endDatetime: string;
  readOnly: boolean; overlap: boolean; freeSpots: number | null;
  canAccept: boolean; canDecline: boolean; canLeave: boolean;
}
export interface InvitationDetail extends MyInvitation { guests: { name: string; isOrganizer: boolean }[] | null }
export type TokenInfo =
  | { available: false }
  | (Omit<InvitationDetail, "id" | "guests" | "readOnly"> & { available: true; isOwner: boolean; invitationId: string | null; myStatus: EffectiveStatus | null });
```

`MyInvitation` no tiene campos de precio, pago, ids de usuario ni email. Los tipos de `database.types.ts` no se regeneran: las RPC se llaman con `callRpc` (que ya usa `supabase.rpc as any`).

## Error Handling

| Situación | Dónde se detecta | Qué ve la persona |
|---|---|---|
| Email inválido, autoinvitación, duplicado, límite de 50 | RPC del titular (`IV007`, `IV008`, `IV006`, `IV005`) | Mensaje bajo el campo (texto del catálogo) |
| Reserva no elegible (cancelada, completada, empezada, turno fijo) | `IV002` | "Ya no se puede invitar a esta reserva"; la sección queda en solo lectura |
| Email sin cuenta al invitar por email | `IV016` | Mensaje bajo el campo: "Esa persona no está registrada en SportBooking. Compartile el link por WhatsApp para que se registre" |
| Reserva impaga al invitar, pedir o regenerar el link, o revocar | `IV013` | "Pagá la reserva para poder invitar jugadores"; la sección se muestra deshabilitada (`blockedReason='UNPAID'`) |
| Aceptar en reserva cancelada o impaga | `IV014` | "Esta reserva ya no está disponible" |
| Aceptar después de haber salido | `IV015` | "Pedile al organizador que te invite de nuevo" |
| No es el titular / no es el invitado | `IV001` / `IV009` | "No tenés permiso…" / "No encontramos esa invitación" |
| Sin lugar | trigger de cupo (`IV003`) | "No quedan lugares disponibles"; se refrescan los lugares libres |
| Turno empezado al aceptar | `IV004` | "El turno ya empezó" |
| Token inexistente, regenerado, reserva cancelada, impaga o turno empezado | `booking_invitation_by_token` | Pantalla "Este link ya no está disponible", sin datos |
| Error de red o no clasificado | `translateError(e, INVITATION_FALLBACK)` | "No pudimos completar la acción. Probá de nuevo" (o el texto de red de `error-messages.ts`) |
| Sin sesión | `auth.uid() IS NULL` en la RPC (`42501`) | La interfaz no llega a llamar; ofrece iniciar sesión |

Las mutaciones muestran el error con el mismo mecanismo de avisos de los demás hooks (`toAppError` + red de seguridad de `MutationCache`). Un fallo al revocar invitaciones en el trigger de cancelación no puede ocurrir por datos de usuario (solo `UPDATE` y `DELETE` por clave); si ocurriera, la transacción de cancelación falla completa en lugar de dejar invitados aceptados en una reserva cancelada.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

**Reflexión de redundancia.** Los criterios de aceptar, rechazar, salir, revocar y reactivar (3.3, 3.4, 4.2 a 4.4, 4.7, 5.2, 5.3, 5.6, 6.2, 1.7, 1.8) se agrupan en tres propiedades de modelo (máquina de estados, unicidad, cupo) en lugar de una por criterio. 3.6 y 3.7 son la misma propiedad. 7.1 a 7.6, 4.6, 11.5 y 1.9 se unifican en una sola propiedad de no exposición. 12.1 a 12.3 se unifican. Los rechazos por reserva impaga (1.10, 2.7, 3.11, 6.7, 6.8, 10.3) forman una propiedad aparte (P18) porque cruzan todas las RPC. Los criterios de catálogo (11.1 a 11.4, 11.7) y los de pantalla (3.2, 3.5, 3.8, 6.1) no son propiedades: van como pruebas de humo o de ejemplo.

### Property 1: Normalización de email

*For any* string `s`, `normalizeEmail(s)` es igual a `lower(trim(s))`, es idempotente (`normalize(normalize(s)) = normalize(s)`), y dos strings que difieren solo en mayúsculas y espacios en los extremos producen el mismo resultado. Además `isValidInviteEmail(s)` es verdadero si y solo si el resultado normalizado tiene la forma `local@dominio.tld` sin espacios y largo ≤ 254, y toda invitación guardada cumple `invitee_email = lower(btrim(invitee_email))`.

**Validates: Requirements 1.1, 1.5, 11.6**

### Property 2: Unicidad por email y por usuario, con reactivación sin duplicados

*For any* secuencia de operaciones (invitar, aceptar por link o por id, rechazar, salir, revocar) sobre una reserva, a lo sumo existe una fila por email normalizado y a lo sumo una por usuario; invitar un email con una fila `PENDING` o `ACCEPTED` se rechaza con "Esa persona ya está invitada"; invitar un email cuya fila está `DECLINED`, `LEFT` o `REVOKED(OWNER)` deja la cantidad de filas igual y la fila en `PENDING`; y un `INSERT` directo que duplique email o usuario falla por restricción.

**Validates: Requirements 1.7, 1.8, 11.6**

### Property 3: Transiciones de estado legales

*For any* secuencia de operaciones sobre cualquier invitación, cada cambio de estado pertenece a la tabla de transiciones del diagrama (`PENDING→ACCEPTED|DECLINED|REVOKED`, `DECLINED→ACCEPTED|PENDING`, `ACCEPTED→LEFT|REVOKED`, `LEFT→PENDING`, `REVOKED(OWNER)→PENDING`), `REVOKED(BOOKING_CANCELLED)` no sale de ese estado, una fila `LEFT` nunca pasa a `ACCEPTED` por aceptar (por id ni por link: falla con "Pedile al organizador que te invite de nuevo"; solo el titular la lleva a `PENDING`), y toda operación que no corresponda a una transición legal se rechaza sin modificar la fila.

**Validates: Requirements 3.3, 3.4, 3.10, 4.2, 4.3, 4.4, 4.7, 4.8, 6.2**

### Property 4: El cupo nunca se excede

*For any* capacidad `c` (entera o nula) y *for any* secuencia de operaciones sobre una reserva, `1 + count(ACCEPTED) ≤ c` se cumple después de cada operación cuando `c` no es nula; la cantidad de filas no revocadas puede superar `c`; una aceptación que lo violaría falla con "No quedan lugares disponibles" sin cambiar el estado; salir o revocar un aceptado libera exactamente un lugar; y con `c` nula toda aceptación elegible tiene éxito. Esto vale también para escrituras directas a la tabla (el trigger es la garantía, no el RPC).

**Validates: Requirements 4.2, 4.4, 5.1, 5.2, 5.3, 5.5, 5.6, 5.7**

### Property 5: Cancelar revoca todo, por cualquier camino

*For any* reserva con cualquier combinación de estados de invitación, cuando la reserva pasa a `CANCELLED` (por `cancel_booking`, por cancelación de un administrador o por un `UPDATE` directo de `status`), todas las filas `PENDING` y `ACCEPTED` pasan a `REVOKED` con motivo `BOOKING_CANCELLED` en la misma transacción, las `DECLINED` y `LEFT` no cambian, se elimina el link de la reserva y el token anterior deja de ser válido.

**Validates: Requirements 8.1, 8.2**

### Property 6: Plazo según la hora del servidor

*For any* reserva y *for any* instante del servidor `t`: si `t < start_datetime` y la reserva es elegible (única, `CONFIRMED` y `PAID`), invitar, aceptar, salir y revocar están permitidos (sujetos a las demás reglas); si `t ≥ start_datetime`, esas operaciones se rechazan ("Ya no se puede invitar a esta reserva" o "El turno ya empezó"), toda fila `PENDING` se informa como `EXPIRED`, y toda fila `ACCEPTED` se conserva y se informa de solo lectura. Las reservas canceladas, completadas o de turno fijo nunca permiten invitar.

**Validates: Requirements 6.6, 8.5, 10.1, 10.2**

### Property 7: Las respuestas no exponen datos de más

*For any* usuario que consulta (titular, invitado en cualquier estado, invitado por link, VENUE_ADMIN de la sede, VENUE_ADMIN de otra sede, ADMIN, usuario sin relación) y *for any* RPC de lectura, el texto de la respuesta no contiene el email, DNI, teléfono, avatar, precio ni estado de pago de otras personas (verificado con valores centinela); las listas de aceptados contienen solo nombre y apellido y solo se devuelven al titular, a un invitado con estado `ACCEPTED` o a un administrador de alcance; un invitado en `PENDING`, `DECLINED`, `LEFT`, `REVOKED` o `EXPIRED` recibe `guests = null`; un VENUE_ADMIN de otra sede, o sin `venue_id`, recibe `[]`; la respuesta de invitar por email a un usuario registrado contiene solo `{ id }` (sin nombre ni datos de la cuenta) y la de un email sin cuenta es solo el mensaje `IV016`.

**Validates: Requirements 1.9, 4.6, 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 11.5**

### Property 8: Un solo link, rotación y respuesta uniforme

*For any* reserva elegible, existe a lo sumo un link activo; llamadas repetidas a obtener devuelven el mismo token de 64 caracteres hexadecimales; después de `n` regeneraciones solo el último token responde `available: true`; y *for any* token inexistente, regenerado, de una reserva cancelada o de un turno ya empezado o de una reserva impaga, la respuesta de `booking_invitation_by_token` es la misma (`{"available": false}`), sin ningún dato de la reserva.

**Validates: Requirements 2.1, 2.2, 2.3, 3.6, 3.7, 3.11**

### Property 9: Autorización

*For any* usuario que no es el titular de la reserva (incluidos VENUE_ADMIN y ADMIN), invitar, obtener o regenerar el link y revocar se rechazan con "No tenés permiso para invitar a esta reserva" sin cambiar datos; *for any* usuario que no es el invitado de una invitación, aceptar, rechazar y salir se rechazan con "No encontramos esa invitación"; *for any* RPC de esta funcionalidad invocada sin sesión, la llamada se rechaza.

**Validates: Requirements 2.6, 4.5, 6.4, 11.4**

### Property 10: Punto azul

*For any* secuencia de eventos y revisiones de un usuario, `my_booking_invitations_unseen()` es verdadero si y solo si existe una invitación visible para ese usuario, `PENDING` con turno futuro o `REVOKED`, cuyo `notified_at` es posterior a su última revisión; crear, reactivar o revocar una invitación enciende el punto del destinatario; aceptar, rechazar o salir por cuenta propia no cambia el resultado; marcar como visto dos veces equivale a hacerlo una vez y `seen_at` nunca retrocede.

**Validates: Requirements 9.1, 9.2, 9.3**

### Property 11: Solo se invita por email a usuarios registrados

*For any* email `e` y *for any* variante de mayúsculas y espacios de `e`: si existe una cuenta con ese email, invitar por email crea (o reactiva) exactamente una invitación `PENDING` con `invitee_user_id` igual a esa cuenta, que aparece en `my_booking_invitations` de esa persona y de nadie más; si no existe ninguna cuenta con ese email, la operación falla con "Esa persona no está registrada en SportBooking. Compartile el link por WhatsApp para que se registre" y no crea ni modifica ninguna fila de `booking_invitations` (en particular, nunca queda una invitación por email sin `invitee_user_id`).

**Validates: Requirements 1.2, 1.3, 1.4, 1.9**

### Property 12: El aviso de superposición coincide con la superposición de intervalos

*For any* par de intervalos de tiempo (como instantes absolutos), el aviso de una invitación `PENDING` es verdadero si y solo si el usuario tiene otra reserva `CONFIRMED` o una invitación `ACCEPTED` con `a.start < b.end` y `a.end > b.start` (intervalos contiguos no se superponen), y aceptar con el aviso encendido tiene éxito si hay lugar.

**Validates: Requirements 12.1, 12.2, 12.3**

### Property 13: Las invitaciones no tocan pago, precio ni notificaciones

*For any* operación de invitación (invitar, aceptar, rechazar, salir, revocar, regenerar, marcar visto), la fila de `bookings` de la reserva (`status`, `payment_status`, `total_price`, `base_price`, `commission_amount`, `paid_at`), las filas de `wallet_transactions` y los conteos de `notifications` y `school_email_queue` son idénticos antes y después.

**Validates: Requirements 8.4, 9.4**

### Property 14: Redirección posterior al login solo a rutas internas

*For any* string `raw`, `safeNextPath(raw)` devuelve `null` o una ruta que empieza con un único `/`, sin esquema, sin `//` ni `/\` al inicio y sin saltos de línea; y *for any* token válido, `safeNextPath(encodeURIComponent("/invitacion/" + token))` decodificado devuelve `/invitacion/<token>`.

**Validates: Requirements 3.1**

### Property 15: El texto de WhatsApp conserva los datos y se recupera tal cual

*For any* nombre de cancha, instante y token, `invitationShareText` contiene el nombre de la cancha, la fecha en formato `formatDateShortAr`, la hora en formato `formatTimeAr` (hora de Argentina) y el link; y decodificar el parámetro `text` de `whatsappShareUrl(texto)` devuelve exactamente el texto original.

**Validates: Requirements 2.4, 10.5**

### Property 16: Los mensajes de error están en español y los desconocidos caen al genérico

*For any* mensaje del catálogo `INVITATION_MESSAGES`, `translateError` lo devuelve sin cambios y ninguno contiene formas de tú (`tienes`, `puedes`, `quieres`, `necesitas`, `deseas`, `debes`); *for any* texto de error en inglés que no esté en las reglas de `error-messages.ts`, `invitationErrorMessage` devuelve "No pudimos completar la acción. Probá de nuevo".

**Validates: Requirements 13.1, 13.2, 13.3**

### Property 17: La agrupación de la pestaña es una partición

*For any* lista de invitaciones del usuario, `groupInvitations` asigna cada invitación a exactamente uno de los grupos `pending`, `accepted` e `history`, no pierde ni duplica ninguna, e incluye las `REVOKED` por cancelación (con el texto "Reserva cancelada" en `invitationStatusMeta`).

**Validates: Requirements 4.1, 8.3**

### Property 18: Las reservas impagas no admiten invitaciones

*For any* reserva única con `status = CONFIRMED` y `payment_status = PENDING` (con cualquier fecha futura, capacidad y usuario), invitar por email, obtener el link, regenerar el link y revocar fallan con "Pagá la reserva para poder invitar jugadores" sin crear ni modificar filas de `booking_invitations` ni de `booking_invite_links`; aceptar falla con un mensaje en español de reserva no disponible; `booking_invitation_by_token` devuelve la misma respuesta `{"available": false}` que para un token inexistente; `booking_invitations_owner` devuelve `canInvite = false` con `blockedReason = 'UNPAID'` y sin link, de modo que la UI muestra la sección deshabilitada con ese texto. Al pasar la reserva a `PAID` (sin otros cambios), las mismas operaciones quedan permitidas.

**Validates: Requirements 1.10, 2.7, 3.11, 6.7, 6.8, 10.3**

## Testing Strategy

Enfoque doble: pruebas de ejemplo para pantallas, mensajes exactos y bordes, y pruebas de propiedades para la lógica con espacio de entrada grande. Mínimo 100 iteraciones por propiedad. Cada prueba lleva el comentario `Feature: invitaciones-reserva, Property N: <texto>`.

### Vitest (`frontend`, `npm test`, `vitest --run`; ya están `fast-check`, `jsdom` y `@testing-library/react`)

| Archivo | Propiedades y ejemplos |
|---|---|
| `lib/invitations.test.ts` | P1 (normalización, validez), P15 (texto y round trip de `whatsappShareUrl`), P16 (catálogo y fallback; barrido de formas de tú sobre `INVITATION_MESSAGES`), P17 (partición); ejemplos de `invitationStatusMeta` ("Reserva cancelada", "Salió" para el titular, "Saliste" para el invitado) |
| `lib/redirect.test.ts` | P14; ejemplos de `//evil.com`, `/\evil.com`, `https://x`, `javascript:` y `/invitacion/<64 hex>` |
| `lib/whatsapp.test.ts` | `whatsappShareUrl` y que `whatsappUrl` existente no cambia |
| `lib/navigation.test.ts` | `reservas` tiene `dot: "invitations"`; la sección se ve para CLIENT, ADMIN, VENUE_ADMIN y TRAINER |
| `components/invitations/invitations-section.test.tsx` | Con hooks simulados (`vi.mock("@/hooks/use-invitations")`): lista con email y nombre según estado, ocupados sobre cupo, formulario deshabilitado con `canInvite=false`, ocultas las acciones para no titular y para turno fijo |
| `components/invitations/invitation-link-page.test.tsx` | Sin sesión: enlaces con `next` y ninguna llamada a hooks de datos; token con formato inválido: "Este link ya no está disponible"; propia reserva: "Esta es tu propia reserva" sin botón Aceptar; aceptada: botón "Salir"; abierta: Aceptar y Rechazar |
| `components/invitations/my-invitations-tab.test.tsx` | Tres grupos, aviso "Ya tenés otro turno a esa hora" sin deshabilitar Aceptar, el "visto" se llama una sola vez con `fetchedAt` |
| `components/layout/nav-dot.test.tsx` | El `MenuItem` de "Mis Reservas" y el ítem del drawer dibujan el punto con `navCtx.invitations = true` y no lo dibujan con `false` |

### SQL (`supabase/tests`, mismo formato que `school_image_ok.sql`: `BEGIN … ROLLBACK`, `RAISE EXCEPTION` si algo falla, `psql "$DB_URL" -v ON_ERROR_STOP=1 -f …`)

Las pruebas simulan la sesión con `set_config('request.jwt.claims', json_build_object('sub', <uuid>, 'role', 'authenticated')::text, true)` (así lo lee `auth.uid()`), crean usuarios insertando en `auth.users` (el trigger `handle_new_user` arma el perfil), crean reservas futuras y para simular "el turno ya empezó" retroceden `start_datetime` con un `UPDATE` dentro de la transacción.

| Archivo | Contenido |
|---|---|
| `booking_invitations.sql` | Ejemplos y bordes: catálogo (RLS activo, sin políticas, sin privilegios para `anon`/`authenticated`, `prosecdef` y `proconfig` de todas las RPC, políticas de `bookings` idénticas a las previas, existe la 114 y es la última), mensajes exactos de cada `IV0xx`, límite de 50 (la 51 falla, revocar una permite otra), turno fijo y reservas canceladas/completadas rechazadas, `has_function_privilege('anon', …)` falso, tabla de emails válidos e inválidos espejo de la de vitest (P1), `INSERT` directo duplicado y `INSERT`/`UPDATE` directo que excede el cupo (P2, P4), el `UPDATE bookings SET status='CANCELLED'` directo revoca (P5), reserva impaga: `IV013` con el mensaje exacto en invitar, link, regenerar y revocar, `IV014` al aceptar y `{available:false}` por token (P18), `LEFT` no acepta (`IV015`) y el titular reinvita, y borrar la cuenta (`profiles.is_active=false` con email `@deleted.invalid`) elimina sus filas y libera lugares |
| `booking_invitations_properties.sql` | Modelo aleatorio con `setseed` fijo: 200 secuencias de 5 a 30 operaciones al azar (con capacidad nula o de 1 a 6, varios usuarios, ambos orígenes) verificando después de cada paso P2, P3, P4, P10, P11 (emails con y sin cuenta, con variantes de mayúsculas y espacios) y P13 contra un modelo en memoria (tabla temporal); 200 pares de intervalos al azar para P12; P6 repitiendo las operaciones antes y después de retroceder `start_datetime`; P7 con DNI, teléfono, email y avatar centinela buscados en `result::text` para cada combinación rol × RPC; P8 y P9 como bucles sobre roles y tokens; P18 con reservas `PENDING` y `PAID` aleatorias contra cada RPC |
| `booking_invitations_concurrency.ps1` | Dos sesiones `psql` (`Start-Job`): la primera abre una transacción, acepta el último lugar y espera con `pg_sleep(5)` antes del `COMMIT`; la segunda intenta aceptar a otro invitado un segundo después. Se verifica que exactamente una aceptó y que `1 + count(ACCEPTED) = capacity` (P4, criterio 5.4). Se corre a mano contra una base local; no es parte de `npm test` |

Las pruebas de humo de la migración (RLS, `search_path`, privilegios) y de la concurrencia no son propiedades: se resuelven con ejemplos únicos o con el script de dos sesiones, porque ejecutarlas 100 veces no aporta más.

## Orden de trabajo y compatibilidad

1. Aplicar `114_booking_invitations.sql` (tablas, triggers, RPC). No cambia nada visible hasta que se publique el frontend, y el frontend viejo no la usa.
2. Publicar el frontend: `lib/*`, hooks, componentes, pestaña, páginas, `next` en login/registro y punto azul.
3. Verificar `npx next build` en `frontend` y los tests, y subir a los dos remotos (`origin` y `sportarg`).

Reversible: `DROP TRIGGER` de las cuatro y `DROP TABLE` de las tres tablas, más las funciones, sin tocar datos de reservas.

## Riesgos y puntos abiertos

- **Confirmación de email.** El vínculo por email (D2) supone que Supabase Auth exige confirmar el email antes de iniciar sesión. Verificar que "Confirm email" está activo en el proyecto.
- **Sondeo de cuentas por email.** `IV016` le dice al titular si un email tiene cuenta. Decisión aceptada por el dueño; mitigada por el alcance (solo reservas propias, pagadas y sin empezar) y porque la respuesta no incluye datos de la cuenta. Si se detectara abuso, se agregaría un límite de intentos por usuario.
- **Anonimización de cuenta.** El trigger sobre `profiles` depende del formato de email `@deleted.invalid` que fija `anonymize_account` (109). Si ese formato cambia, hay que actualizar el trigger (los requisitos 11.9 y 11.10 lo exigen).
- **Link reutilizable.** Quien reciba el link puede reenviarlo. Lo acotan el cupo, la visibilidad solo de nombres, regenerar el link y revocar invitados (como dice el supuesto de los requisitos).
- **Cupo bajado por un administrador.** Si `facilities.capacity` baja por debajo de los aceptados, se conservan los aceptados y no entran más.
- **Reservas impagas.** No admiten invitaciones, así que el cron `cron-cancel-unpaid` no necesita tocar invitaciones. Si en el futuro se permitiera invitar a reservas impagas, habría que revisar este punto: el trigger de cancelación ya las revocaría.
- **Sin tiempo real.** La lista del titular se actualiza al volver a enfocar la ventana (`refetchOnWindowFocus`, `staleTime: 0` en esa consulta). Un canal de Realtime no entra en esta etapa.
