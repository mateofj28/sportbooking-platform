# Design Document

## Overview

Este diseño cubre 18 requisitos de ajustes de interfaz y de texto en SportBooking. La mayoría son cambios de texto en el frontend. Cuatro tienen lógica nueva: el resumen de cancelación de un turno fijo, el texto de cancelación de una reserva, la validación de fotos de profesores y la corrección de "Septima"/"Octaba".

Hallazgos de la exploración del código (confirman o corrigen los supuestos de los requisitos):

| Tema | Hallazgo | Decisión |
|---|---|---|
| Origen de "Septima"/"Octaba" | No aparece en `frontend/src`, `supabase/functions` ni en las migraciones (solo "Crucesitas Séptima/Octava" en `034_ar_localities.sql`, ya con tilde y correcto). Por lo tanto es un **dato cargado en la base** (nombre de una división de escuela, de una categoría de deporte o texto de una escuela). | Req. 12.3: la migración corrige los datos. No hay cambio de código (12.4 no aplica). |
| Bucket de fotos de profesores | **Ya existe** el bucket público `schools` (migración 086): carpeta = id de la escuela, políticas de insert/update/delete con `can_upload_school_folder`, y `school_image_ok` valida `photo_url` dentro de `schools/<school_id>/` desde `school_save_teacher`. `teachers-tab.tsx` ya usa `ImageUpload bucket="schools"`. | No se crea un bucket nuevo (Req. 12.11: si ya existe el bucket `schools`, no se crea ni redefine nada). Se documenta en la migración. Faltan: restringir tipos a JPG/PNG/WebP (hoy el bucket y `ImageUpload` aceptan GIF), y el `Avatar` con iniciales ya cubre 12.5 y 12.6. |
| Siguiente migración | La última es `112_notifications_12h.sql`. | **`113_ajustes_textos.sql`**. |
| Monto a devolver al cancelar turno fijo | `RECURRING_BOOKING_SELECT` ya trae, por cada reserva de la serie, `status`, `payment_status`, `total_price` y `start_datetime`. `cancel-recurring` cancela las `CONFIRMED` con inicio `>= now + 24h` (o `>= now` para un admin sobre la serie ajena) y `cancel_booking` devuelve el 100% de lo pagado. Un cambio de tarifa solo reprecia fechas **impagas** (029/030), así que `total_price` de una fecha pagada no cambia. | **Cálculo en cliente**, sin RPC nueva. Es una función pura y testeable que replica el filtro del servidor. |
| Emails y `RAISE EXCEPTION` | Búsqueda de formas de "tú" (`tienes|puedes|quieres|necesitas|deseas|debes|Haz|Ve a|Ingresa|Selecciona|Elige|…`) en `supabase/functions` y en las migraciones: sin coincidencias en mensajes de error ni emails. En `frontend/src` tampoco hay formas con "tú". | No hay funciones ni `RAISE` para redefinir por voseo. La migración 113 queda con la corrección de datos y la restricción del bucket. No hace falta redeploy de Edge Functions, salvo que la implementación encuentre un texto nuevo. |
| Redirección tras reservar | La reserva única ya hace `router.push("/bookings")` en `onSuccess`. El turno fijo muestra un panel de resultado (`recurringResult`, líneas ~729-760 de `facilities/[id]/page.tsx`) con botón "Ver mis reservas". | Reemplazar el panel por redirección. Las fechas omitidas se informan con un aviso (toast) antes de redirigir. |
| Estado de los textos | Varios textos ya están en voseo (`¿Cómo querés pagar…?`, `¿Seguro que querés…`, `Gestioná todas tus reservas deportivas`, `Elegí un complejo…`). Otros difieren del texto exacto pedido. | Para cada pantalla se reemplaza por el texto exacto del requisito. Se enumeran abajo con su archivo. |

## Architecture

No hay componentes nuevos de infraestructura. Los cambios se reparten en tres capas.

```mermaid
flowchart LR
  subgraph Frontend[Frontend Next.js]
    P[Pantallas con textos nuevos]
    L[lib/ajustes-textos.ts<br/>funciones puras]
    U[lib/image-validation.ts]
    S[lib/recurring-cancel.ts]
  end
  subgraph Base[Supabase Postgres]
    M113[Migración 113<br/>corrección de datos + bucket schools]
    G[school_image_ok / school_save_teacher<br/>sin cambios]
  end
  subgraph EF[Edge Functions]
    CR[cancel-recurring<br/>sin cambios]
  end
  P --> L
  P --> U
  P --> S
  S -. replica el filtro .-> CR
  U --> G
  M113 --> G
```

Decisión: la lógica que arma textos con datos (cancelación, turno fijo, pago, aviso de horario) se extrae a funciones puras en `frontend/src/lib/` para poder probarla con propiedades. Los textos fijos quedan en los componentes.

## Components and Interfaces

### 1. Textos fijos por pantalla (Req. 1 a 6, 9 a 11, 13, 14, 15)

| Req. | Archivo | Cambio |
|---|---|---|
| 1.1-1.3 | `app/(auth)/login/page.tsx`, `globals.css` | El campo Email se ve negro en modo oscuro/celular por estilos de `input` (autofill del navegador o color heredado). Se fuerza `color` con el token `text-foreground` en el `input` de HeroUI (`classNames.input`) y, si hace falta, una regla `input:-webkit-autofill` en `globals.css` con `-webkit-text-fill-color: var(--heroui-foreground)`. Sin hex fijos. |
| 1.4-1.6 | `app/(auth)/login/page.tsx` | Título, subtítulo y enlace exactos. |
| 2, 3 | `app/page.tsx` | Textos de Landing. El número de cada paso (`StepCard`) lleva `text-white!` sobre `bg-primary`. |
| 4 | `app/(client)/facilities/page.tsx` | Subtítulo (línea 93) y estado vacío "Intentá con otro nombre.". |
| 5.1-5.4, 5.6 | `app/(client)/facilities/[id]/page.tsx` | Instrucción (línea 499) y etiquetas. |
| 5.5 | idem + `lib/ajustes-textos.ts` | `recurringDatesText`. |
| 6 | `components/shared/recurring-pay-modal.tsx` | Descripciones y aviso con `payAllDescription` y `payNextDescription`. El modal lo comparte `create-recurring-class` con `noun="clase fija"`. Los textos nuevos aplican con `noun === "turno fijo"`. Para otros `noun` se conserva el texto actual. |
| 9 | `app/(auth)/register/page.tsx` | Títulos, campo "Repetir contraseña" / "Repetí tu contraseña" y panel violeta con `text-white!`. |
| 10 | `app/(client)/inicio/page.tsx` | "Agendá tu próximo partido", "No tenés reservas próximas.", "Explorá por deporte", y "Fútbol" con tilde. La tilde afecta solo a la etiqueta visible. `sportEmoji()` normaliza con NFD y no cambia. |
| 11 | `app/(client)/bookings/page.tsx` | Subtítulo, vacíos "No hay reservas próximas", "No tenés reservas", "No tenés turnos fijos". |
| 13 | `app/(client)/mis-alumnos/page.tsx`, `components/school/apply-modal.tsx` | Botón "+Agregar hijo/a", título de modal, leyenda de privacidad, vacío con enlace a `/escuelas?desde=hijos`, "Sin postular a esta escuela:", "Agregar y postular.". |
| 12.1, 13.5 | `app/(client)/escuelas/[id]/page.tsx`, `app/(client)/escuelas/page.tsx` | Banner "Postulá a tu hijo/a". Se omite cuando la URL trae `?desde=hijos` (lectura con `useSearchParams`). |
| 14 | `components/school/apply-modal.tsx` | Los tres textos. La verificación "¿Cuánto es 2+2?" y su validación existentes no se tocan. |
| 15 | `app/(client)/facilities/[id]/page.tsx` (modal de línea ~828) | Título "No vas a poder cancelar" y texto exacto. |

### 2. Funciones puras nuevas (`frontend/src/lib/ajustes-textos.ts`)

```ts
import { formatPoints } from "@/lib/points";
import { formatClock, formatDateAr } from "@/lib/datetime";

const CANCEL_WINDOW_MS = 24 * 60 * 60 * 1000;

/** Plural en minúscula: 0=Lunes … 6=Domingo -> "lunes", "martes", … */
export const WEEKDAY_PLURAL = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábados", "domingos"] as const;
```

Nota de implementación: `lunes`, `martes`, `miércoles`, `jueves` y `viernes` no cambian en plural. `sábado` y `domingo` agregan "s". El arreglo debe tener los siete valores correctos y la función verifica que el índice esté entre 0 y 6.

```ts
/** Req. 5.5 */
export function recurringDatesText(dayOfWeek: number): string;
/** "Se reservarán las próximas 8 fechas de los {día}. Aquellas que no estén disponibles se omitirán. (Te vamos a avisar)" */

/** Req. 6.2 y 6.3 */
export function payAllDescription(pricePerDate: number, dates: number): string;   // "{monto} créditos por las {n} fechas."
export function payNextDescription(pricePerDate: number): string;                  // "{monto} créditos. Al resto las pagás después."

/** Req. 7.3 */
export function slotTakenMessage(time: string): string;  // "El turno de las {formatClock(time)} ya no está disponible. Elegí otro horario."

/** Req. 15.1 y 15.4: inicio a menos de 24 h (estrictamente) del instante `nowMs` (serverNow()). */
export function startsWithinCancelWindow(startMs: number, nowMs: number): boolean;

/** Req. 16.1 a 16.3 */
export function cancelBookingText(input: {
  facilityName: string; startDatetime: string; paid: boolean; totalPrice: number;
}): string;
```

Detalles de formato:
- `formatPoints(n)` ya devuelve "63,000 créditos". Para evitar "créditos créditos", `payAllDescription` usa el valor de `formatPoints` tal cual, y el texto final es `${formatPoints(total)} por las ${n} fechas.` (el sufijo "créditos" viene de `formatPoints`).
- `cancelBookingText` arma la fecha con `formatDateAr(iso)` y le quita la coma posterior al día de la semana que agrega `es-AR`, para dar "miércoles 23 de diciembre de 2026". La fecha es siempre en hora de Argentina.
- La frase de devolución se agrega solo si `paid` es verdadero: `" (Al aceptar te devolvemos " + formatPoints(totalPrice) + " a tu billetera)"`.

### 3. Resumen de cancelación de turno fijo (`frontend/src/lib/recurring-cancel.ts`)

```ts
export interface SeriesBookingLite {
  status: string;              // 'CONFIRMED' | 'CANCELLED' | 'COMPLETED' | …
  paymentStatus?: string;      // 'PAID' | 'PENDING'
  startDatetime: string;       // ISO UTC
  totalPrice?: number;
}

export interface SeriesCancelSummary { count: number; refundTotal: number; paidCount: number }

/**
 * Replica el filtro de la Edge Function cancel-recurring:
 *   status = CONFIRMED y start >= (clientRules ? now + 24h : now).
 */
export function summarizeSeriesCancel(
  bookings: SeriesBookingLite[], nowMs: number, clientRules: boolean,
): SeriesCancelSummary;

export function seriesCancelText(s: SeriesCancelSummary): string;
```

Reglas:
- `count` = reservas `CONFIRMED` con `startMs >= nowMs + (clientRules ? 24h : 0)`.
- `refundTotal` = suma de `totalPrice` de esas mismas reservas cuando `paymentStatus === 'PAID'`.
- `seriesCancelText` arma: "Se cancelarán todas las reservas posteriores de este turno fijo ({n} próximas). Las reservas pasadas no se modifican, y las reservas que empiezan en menos de 24hs se mantienen." + (si `refundTotal > 0`) " Por las fechas que ya fueron abonadas (y canceladas) se te devuelven {formatPoints(refundTotal)}." + " Esta acción no se puede deshacer."
- Se pasa `serverNow()` como `nowMs`. `clientRules` es `true` en la pantalla de cliente porque solo lista turnos fijos propios (`useRecurringBookings` filtra por `user_id`), igual que `appliesClientRules` en el servidor. El parámetro queda para el caso de un panel de administración que muestre series ajenas (Req. 17.6).
- El modal de `app/(client)/bookings/page.tsx` (líneas ~361-390) usa `summarizeSeriesCancel(seriesToCancel.bookings, serverNow(), true)` en lugar de `upcomingCount`.
- `rowToRecurring.upcomingCount` queda como está (lo usan otras pantallas). Solo cambia el modal.

Alternativa descartada: RPC de lectura. Agrega una migración y una llamada de red para un dato que el cliente ya tiene cargado. El riesgo (desfase entre el modal y el servidor) se acota porque `useCancelRecurringBooking` invalida las consultas y porque la propiedad 1 compara el cálculo con el filtro del servidor. Si el servidor cambiara su regla, hay que cambiar `summarizeSeriesCancel` en el mismo commit.

### 4. Cancelación de reserva única (Req. 16)

- `app/(client)/bookings/[id]/page.tsx` (línea ~212): `message={cancelBookingText({ facilityName: booking.facility.name, startDatetime: booking.startDatetime, paid: booking.paymentStatus === "PAID", totalPrice: Number(booking.totalPrice) })}`.
- `components/shared/cancel-booking-modal.tsx` es el modal del panel de administración y habla del cliente en tercera persona ("la reserva de {clientName}"). No cambia, pero ya no contiene "¿Seguro que deseas…?". Se confirma con una búsqueda de texto.
- `app/(client)/bookings/page.tsx`: si la lista abre un modal de cancelación de reserva única, usa la misma función.

### 5. Horarios no disponibles (Req. 7)

`components/shared/availability-picker.tsx` (líneas ~340-358): el botón de un horario no disponible hoy usa `bg-default-100 text-default-300 line-through`. Cambia a `bg-default-200 text-default-500 border-default-200 cursor-not-allowed` (token `default`, legible), conserva `disabled` y agrega `aria-disabled="true"` y un `title` "No disponible". El horario disponible conserva su clase actual.

El aviso de 7.3 vive en `facilities/[id]/page.tsx` donde hoy se valida el horario (`slotTakenMessage(time)`), sin tocar la validación.

### 6. Redirección tras reservar (Req. 8)

`app/(client)/facilities/[id]/page.tsx`:
- Reserva única: ya redirige. Se mantiene.
- Turno fijo: en `confirmRecurringBooking.onSuccess` se elimina `setRecurringResult` y su panel (líneas ~729-760). Se hace `setPayChoiceOpen(false)`, si `res.skippedCount > 0` se muestra un toast con `useToastStore` ("{k} fecha(s) no estaban disponibles y se omitieron."), y `router.push("/bookings")`.
- Req. 8.3: los errores ya quedan en la página (la mutación no redirige en `onError`). `invokeFunction` traduce el error. Se usa `toAppError` donde hoy hay `new Error(error)` solo si el texto llega en inglés. `lib/error-messages.ts` ya cubre las redes globales.
- Req. 8.4: `invalidateAll` en `onSuccess` de ambas mutaciones invalida `['bookings']` y `['recurring-bookings']`, por lo que "Mis reservas" muestra la reserva nueva al montarse.

### 7. Fotos de profesores (Req. 12.5 a 12.14)

Lo que ya existe y se conserva: `useSaveTeacher` con `p_photo_url`, `school_image_ok`, políticas del bucket `schools`, y `Avatar` de HeroUI con `name` (muestra iniciales sin foto o si falla la imagen) en `escuelas/[id]/page.tsx` y `teachers-tab.tsx`.

Cambios:
1. **Validación de archivo (12.7, 12.10)**: nueva `lib/image-validation.ts`.

```ts
export const PHOTO_MAX_BYTES = 5 * 1024 * 1024;
export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export function validatePhotoFile(file: { type: string; size: number }): string | null; // null = válido; si no, mensaje en español
```

   `ImageUpload` recibe una prop opcional `allowGif` (por defecto `true`, para no cambiar venues, facilities y avatars). `teachers-tab.tsx` la usa con `allowGif={false}`, que aplica `validatePhotoFile` y `accept="image/png,image/jpeg,image/webp"`. Mensaje: "Formato no permitido. Usá JPG, PNG o WebP" y "La imagen supera los 5 MB".
2. **Bucket (12.11, 12.14)**: el bucket `schools` ya es público con políticas por carpeta. La migración 113 documenta en un comentario que se reutiliza y, para que la base también rechace GIF en fotos de profesores, hace `UPDATE storage.buckets SET allowed_mime_types = ARRAY['image/jpeg','image/png','image/webp'] WHERE id = 'schools'`. Antes de aplicarlo se verifica que ningún campo `logo_url` de escuelas sea `.gif` (consulta de control en la migración con `RAISE NOTICE`, sin abortar). Si hubiera GIF existentes, se omite el `UPDATE` y se deja la validación solo en el cliente.
3. **Guard (12.12, 12.13)**: `school_image_ok` + `school_save_teacher` ya rechazan una URL fuera de `schools/<school_id>/` con "La foto tiene que subirse desde la app". No se redefinen.
4. **Quitar foto (12.9)**: el botón X de `ImageUpload` ya llama `onChange("")`, y `school_save_teacher` guarda `NULL` con `NULLIF`.

### 8. Corrección de "Septima" / "Octaba" (Req. 12.2 a 12.4)

La migración 113 corrige los valores en las columnas de texto donde pueden haberse cargado, con reemplazo por palabra completa y sin distinguir mayúsculas, conservando la primera letra en mayúscula cuando la tenía:

```sql
-- 113 · Ajustes de textos
-- Datos: "Septima" -> "Séptima", "Octaba" -> "Octava" (idempotente).
UPDATE public.school_divisions SET name = regexp_replace(regexp_replace(name, '\mSeptima\M', 'Séptima', 'g'), '\mOctaba\M', 'Octava', 'g')
 WHERE name ~ '\m(Septima|Octaba)\M';
-- Igual para sport_categories.name, schools.name y schools.description.
```

`\m` y `\M` son los límites de palabra de Postgres. Una segunda ejecución no encuentra coincidencias. Si la corrección cambiara un `name` de `sport_categories` y chocara con el índice único `(sport_id, lower(btrim(name)))`, se salta esa fila con `NOT EXISTS`. Se registra con `RAISE NOTICE` la cantidad de filas corregidas por tabla para que quien aplica la migración confirme dónde estaba el dato. Si en producción no hay coincidencias, el dato estaba en otra columna y hay que ampliar la lista antes de dar el requisito por cumplido (riesgo listado abajo).

### 9. Voseo en emails y base (Req. 18)

- Sin cambios de código en `supabase/functions` ni `RAISE EXCEPTION` por voseo (hallazgo de la exploración). Se agrega una verificación de texto repetible con el patrón de `diseno.md`.
- Mensajes nuevos que lleguen en inglés se agregan como reglas en `lib/error-messages.ts`.
- La migración se numera 113. Si al implementar ya existe otra, usar la siguiente.

## Data Models

Sin tablas ni columnas nuevas. Tipos nuevos del frontend:

```ts
interface SeriesBookingLite { status: string; paymentStatus?: string; startDatetime: string; totalPrice?: number }
interface SeriesCancelSummary { count: number; refundTotal: number; paidCount: number }
```

`RecurringBooking.bookings` (en `use-bookings.ts`) ya es compatible con `SeriesBookingLite`.

## Error Handling

| Situación | Manejo |
|---|---|
| Archivo de foto con tipo o tamaño inválido | `validatePhotoFile` devuelve el mensaje; se muestra con `addToast` y no se sube. |
| Foto con URL fuera de la carpeta de la escuela | `school_save_teacher` lanza `SC002` "La foto tiene que subirse desde la app". |
| Subida por quien no administra la escuela | La política de Storage la deniega; `ImageUpload` muestra el error traducido por `translateError`. |
| Falla la creación de reserva o turno fijo | Se queda en la página y muestra el error. No hay redirección. |
| Turno fijo con fechas omitidas | Toast con la cantidad y redirección. |
| Horario que dejó de estar disponible | Mensaje de `slotTakenMessage`; la validación existente no cambia. |
| Cancelación de serie sin fechas cancelables | El modal muestra "(0 próximas)" y omite la frase de devolución. |
| Cancelación de serie con una fecha cancelada en paralelo | Sin cambios: `cancel-recurring` saltea `WL004`. El modal puede mostrar un monto levemente mayor. El toast posterior usa el `refunded` real del servidor. |

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: El resumen de cancelación de serie coincide con el filtro del servidor

For any lista de reservas de una serie (con estados, estados de pago, instantes de inicio y precios arbitrarios), any instante `now` y any valor de `clientRules`, `summarizeSeriesCancel` devuelve `count` igual a la cantidad de reservas `CONFIRMED` con inicio `>= now + (clientRules ? 24 h : 0)`, y `refundTotal` igual a la suma de `totalPrice` de esas mismas reservas que están `PAID`; el texto generado contiene `count` y contiene la frase de devolución con `formatPoints(refundTotal)` si y solo si `refundTotal > 0`, y siempre termina en "Esta acción no se puede deshacer.".

**Validates: Requirements 17.1, 17.2, 17.3, 17.4, 17.5, 17.6, 17.7**

### Property 2: El texto de cancelación de reserva refleja el pago

For any nombre de cancha, instante de inicio, estado de pago y total, `cancelBookingText` contiene el nombre de la cancha y la fecha en letras de Argentina, y contiene la frase "Al aceptar te devolvemos" con `formatPoints(total)` si y solo si la reserva está pagada, y nunca contiene "Seguro que deseas".

**Validates: Requirements 16.1, 16.2, 16.3, 16.4**

### Property 3: El aviso de no cancelación depende solo de las 24 horas

For any inicio `startMs` y any instante `nowMs`, `startsWithinCancelWindow(startMs, nowMs)` es verdadero si y solo si `startMs - nowMs < 24 h`.

**Validates: Requirements 15.1, 15.4**

### Property 4: El texto del turno fijo nombra el día elegido en plural y en minúscula

For any día de la semana entre 0 y 6, `recurringDatesText(d)` contiene "las próximas 8 fechas de los", el nombre del día en plural, todo en minúscula, y "(Te vamos a avisar)".

**Validates: Requirements 5.5**

### Property 5: Los montos del modal de pago son los reales

For any precio entero por fecha `p >= 0` y any cantidad de fechas `n >= 1`, `payAllDescription(p, n)` contiene `formatPoints(p * n)` y el número `n`, y `payNextDescription(p)` contiene `formatPoints(p)`.

**Validates: Requirements 6.2, 6.3**

### Property 6: El aviso de horario ocupado formatea la hora

For any hora `HH:MM` válida, `slotTakenMessage(hora)` contiene `formatClock(hora)` y termina en "Elegí otro horario.".

**Validates: Requirements 7.3**

### Property 7: Validación de archivos de foto

For any tipo MIME y any tamaño en bytes, `validatePhotoFile` devuelve `null` si y solo si el tipo es `image/jpeg`, `image/png` o `image/webp` y el tamaño es de 5 MB o menos; en cualquier otro caso devuelve un mensaje no vacío en español.

**Validates: Requirements 12.7, 12.10**

### Property 8: La base solo acepta fotos de la carpeta de la escuela

For any escuela `s` y any URL `u`, `school_image_ok(s, u)` es verdadero si y solo si `u` es nula, vacía, o es una URL pública del bucket `schools` dentro de la carpeta `s` con hasta 500 caracteres.

**Validates: Requirements 12.12, 12.13**

### Property 9: La corrección de nombres es idempotente y completa

For any texto, aplicar la corrección "Septima" → "Séptima" y "Octaba" → "Octava" produce un texto sin "Septima" ni "Octaba" como palabras completas, y aplicarla dos veces da el mismo resultado que aplicarla una vez.

**Validates: Requirements 12.2, 12.3**

## Testing Strategy

Dual: propiedades con `fast-check` (mínimo 100 iteraciones por propiedad) y pruebas por ejemplo. Cada propiedad lleva la etiqueta **Feature: ajustes-ux-voseo, Property N: {texto}**. El frontend no tiene corredor de pruebas configurado hoy. Se agrega `vitest` y `fast-check` como dependencias de desarrollo, con `vitest --run` para una sola ejecución.

Pruebas de propiedades (funciones puras en `frontend/src/lib/`):
- Propiedad 1: generador de series con 0 a 12 reservas, estados y pagos mezclados, instantes alrededor de `now ± 72 h`. Se compara con un modelo escrito aparte que reproduce el filtro de `cancel-recurring` (`cutoff = clientRules ? now + 24h : now`, `gte`).
- Propiedades 2 a 6: generadores de nombres (incluidos acentos y caracteres especiales), fechas, montos enteros y horas.
- Propiedad 7: tipos MIME arbitrarios y tamaños alrededor de 5 MB (borde `5 * 1024 * 1024` y `+1`).
- Propiedad 8: prueba SQL contra la base de desarrollo, con UUID y rutas generados. Los casos de borde (otra escuela, otro bucket, 501 caracteres) van como ejemplos.
- Propiedad 9: la función de reemplazo se escribe también en TypeScript (misma regla `\b`) para probarla. La migración usa la expresión equivalente de Postgres y se verifica con ejemplos antes y después.

Pruebas por ejemplo y de humo:
- Textos fijos (Req. 1 a 6, 9 a 11, 13, 14): render de cada pantalla y verificación del texto exacto.
- Req. 7: render del selector con un horario ocupado: clase `default`, `disabled` y `aria-disabled`.
- Req. 8: con el router simulado, el éxito de reserva y de turno fijo llama `push("/bookings")` sin panel intermedio, y un error no redirige.
- Req. 12.5 y 12.6: `Avatar` con foto y con `photoUrl` nulo (iniciales).
- Req. 12.14 y 16.5: integración contra la base, 1 a 2 ejemplos (usuario sin permiso, cancelación pagada devuelve el 100%).
- Req. 13.5: la página de escuelas con y sin `?desde=hijos`.
- Req. 18: búsqueda del patrón de formas de "tú" en `frontend/src`, `supabase/functions` y `supabase/migrations`, y `npx next build` sin errores.

## Risks and Open Points

- **Dato de "Septima"/"Octaba"**: el repositorio no permite saber en qué columna está cargado. La migración cubre `school_divisions.name`, `sport_categories.name`, `schools.name` y `schools.description` y deja el conteo en `RAISE NOTICE`. Si el conteo es cero, hay que consultar la base de producción y ampliar la lista.
- **Bucket `schools` sin GIF**: restringir los tipos permitidos también afecta logos de escuela. La migración lo verifica antes de aplicar.
- **Modal compartido**: `recurring-pay-modal.tsx` lo usan turnos fijos y clases fijas. Los textos nuevos del Req. 6 se condicionan a `noun === "turno fijo"` para no cambiar el flujo de clases.
- **Cálculo en cliente del reembolso**: depende de que el servidor mantenga la regla de las 24 h. Queda cubierta por la Propiedad 1 y por un comentario cruzado en `cancel-recurring/index.ts`.
