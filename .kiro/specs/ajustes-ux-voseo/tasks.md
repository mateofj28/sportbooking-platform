# Implementation Plan: ajustes-ux-voseo

## Overview

Lenguaje: TypeScript (frontend Next.js + HeroUI) y SQL (migración 113). Primero se crea la infraestructura de pruebas y las funciones puras de `frontend/src/lib/`, después se conectan a las pantallas, luego los textos fijos, las fotos de profesores y la migración, y al final la verificación global. No hay cambios en Edge Functions salvo un comentario cruzado en `cancel-recurring`.

## Tasks

- [x] 1. Preparar pruebas y funciones puras de `lib/`
  - [x] 1.1 Agregar `vitest` y `fast-check` como dependencias de desarrollo
    - Agregar también `@testing-library/react`, `@testing-library/jest-dom` y `jsdom`
    - Script `test` con `vitest --run` en `frontend/package.json` y configuración mínima con alias `@` y `environment: "jsdom"` (con el setup de `@testing-library/jest-dom`)
    - _Requirements: 18.7_

  - [x] 1.2 Crear `frontend/src/lib/ajustes-textos.ts`
    - `WEEKDAY_PLURAL`, `recurringDatesText`, `payAllDescription`, `payNextDescription`, `slotTakenMessage`, `startsWithinCancelWindow`, `cancelBookingText`
    - Usar `formatPoints`, `formatClock` y `formatDateAr`; fecha en letras sin la coma tras el día de la semana
    - _Requirements: 5.5, 6.2, 6.3, 7.3, 15.1, 15.4, 16.1, 16.2, 16.3, 18.6_

  - [x]* 1.3 Escribir property test de `cancelBookingText`
    - **Property 2: El texto de cancelación de reserva refleja el pago**
    - **Validates: Requirements 16.1, 16.2, 16.3, 16.4**

  - [x]* 1.4 Escribir property test de `startsWithinCancelWindow`
    - **Property 3: El aviso de no cancelación depende solo de las 24 horas**
    - **Validates: Requirements 15.1, 15.4**

  - [x]* 1.5 Escribir property test de `recurringDatesText`
    - **Property 4: El texto del turno fijo nombra el día elegido en plural y en minúscula**
    - **Validates: Requirements 5.5**

  - [x]* 1.6 Escribir property test de las descripciones de pago
    - **Property 5: Los montos del modal de pago son los reales**
    - **Validates: Requirements 6.2, 6.3**

  - [x]* 1.7 Escribir property test de `slotTakenMessage`
    - **Property 6: El aviso de horario ocupado formatea la hora**
    - **Validates: Requirements 7.3**

  - [x] 1.8 Crear `frontend/src/lib/recurring-cancel.ts`
    - `SeriesBookingLite`, `SeriesCancelSummary`, `summarizeSeriesCancel(bookings, nowMs, clientRules)` y `seriesCancelText`
    - Replicar el filtro de `cancel-recurring` (`CONFIRMED` y `start >= now + 24h`, o `>= now` sin reglas de cliente)
    - Agregar un comentario cruzado en `supabase/functions/cancel-recurring/index.ts` que apunte a este archivo
    - _Requirements: 17.1, 17.2, 17.3, 17.4, 17.5, 17.6, 17.7_

  - [x]* 1.9 Escribir property test de `summarizeSeriesCancel`
    - **Property 1: El resumen de cancelación de serie coincide con el filtro del servidor**
    - **Validates: Requirements 17.1, 17.2, 17.3, 17.4, 17.5, 17.6, 17.7**

  - [x] 1.10 Crear `frontend/src/lib/image-validation.ts`
    - `PHOTO_MAX_BYTES`, `PHOTO_TYPES` y `validatePhotoFile` con mensajes en español ("Formato no permitido. Usá JPG, PNG o WebP", "La imagen supera los 5 MB")
    - _Requirements: 12.7, 12.10_

  - [x]* 1.11 Escribir property test de `validatePhotoFile`
    - **Property 7: Validación de archivos de foto**
    - **Validates: Requirements 12.7, 12.10**

- [x] 2. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 3. Cancelaciones, aviso de 24 h, horarios y redirección
  - [x] 3.1 Usar `cancelBookingText` en la cancelación de reserva única
    - Editar `app/(client)/bookings/[id]/page.tsx` y, si hay otro modal de reserva única, `app/(client)/bookings/page.tsx`
    - Reemplazar el texto "¿Seguro que deseas…?" y verificar por búsqueda que no quede en otra pantalla de cancelación de reserva
    - _Requirements: 16.1, 16.2, 16.3, 16.4_

  - [x] 3.2 Usar `summarizeSeriesCancel` y `seriesCancelText` en el modal de cancelar serie
    - Editar `app/(client)/bookings/page.tsx` con `serverNow()` y `clientRules = true`
    - _Requirements: 17.1, 17.2, 17.3, 17.4, 17.5, 17.7_

  - [x] 3.3 Actualizar el modal de no cancelación
    - Editar `app/(client)/facilities/[id]/page.tsx`: título "No vas a poder cancelar", texto exacto, evaluación con `startsWithinCancelWindow(start, serverNow())` para reserva única y turno fijo
    - _Requirements: 15.1, 15.2, 15.3, 15.4_

  - [x] 3.4 Mostrar los horarios no disponibles en gris
    - Editar `components/shared/availability-picker.tsx`: clases `bg-default-200 text-default-500 border-default-200 cursor-not-allowed`, `disabled`, `aria-disabled="true"` y `title`; el horario disponible no cambia
    - Usar `slotTakenMessage` en la validación de `facilities/[id]/page.tsx` sin cambiar la lógica
    - _Requirements: 7.1, 7.2, 7.3, 7.4_

  - [x] 3.5 Redirigir a "Mis reservas" tras crear un turno fijo
    - En `facilities/[id]/page.tsx` quitar `recurringResult` y su panel; en `onSuccess` cerrar el modal, mostrar toast si hay fechas omitidas y `router.push("/bookings")`
    - Mantener la reserva única con `router.push` y confirmar que los errores no redirigen y se traducen con `toAppError`
    - Confirmar que `invalidateAll` invalida `bookings` y `recurring-bookings`
    - _Requirements: 8.1, 8.2, 8.3, 8.4_

  - [x]* 3.6 Escribir pruebas por ejemplo de la redirección y del selector
    - Router simulado: éxito de reserva y de turno fijo llama `push("/bookings")`, un error no redirige
    - Render del selector con un horario ocupado: clase `default`, `disabled` y `aria-disabled`
    - _Requirements: 7.1, 7.4, 8.1, 8.2, 8.3_

- [x] 4. Textos fijos de pantallas
  - [x] 4.1 Arreglar contraste del email en el login y actualizar sus textos
    - `app/(auth)/login/page.tsx` y `globals.css`: color con tokens del tema (`text-foreground`, regla `:-webkit-autofill` con variable del tema) en modo oscuro y menos de 640 px
    - Título "¡Hola de nuevo!", subtítulo y enlace "¿No tenés cuenta? Registrate gratis"
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6_

  - [x] 4.2 Actualizar la Landing
    - `app/page.tsx`: textos de la sección principal, pasos, beneficios y llamado a complejos; números de paso con `text-white!` sobre `bg-primary`
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8_

  - [x] 4.3 Actualizar textos del listado de complejos y de la pantalla de reserva
    - `app/(client)/facilities/page.tsx`: subtítulo y "Intentá con otro nombre."
    - `app/(client)/facilities/[id]/page.tsx`: instrucción, etiquetas "Elegí el día", "Elegí el día de la semana", "Elegí la hora de inicio", `recurringDatesText` y el texto de pago del turno fijo
    - _Requirements: 4.1, 4.2, 5.1, 5.2, 5.3, 5.4, 5.5, 5.6_

  - [x] 4.4 Actualizar el modal de pago del turno fijo
    - `components/shared/recurring-pay-modal.tsx`: textos nuevos solo cuando `noun === "turno fijo"` con `payAllDescription` y `payNextDescription`; conservar el texto actual para otros `noun` y los modos ALL, NEXT y NONE
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6_

  - [x] 4.5 Actualizar registro, inicio y Mis reservas
    - `app/(auth)/register/page.tsx`: títulos, "Repetir contraseña" / "Repetí tu contraseña", panel violeta con `text-white!`
    - `app/(client)/inicio/page.tsx`: textos nuevos y "Fútbol" con tilde solo en la etiqueta visible, sin tocar claves internas ni `sportEmoji()`
    - `app/(client)/bookings/page.tsx`: subtítulo y vacíos
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 10.1, 10.2, 10.3, 10.4, 10.5, 11.1, 11.2, 11.3, 11.4_

  - [x] 4.6 Actualizar textos de escuelas e hijos
    - `app/(client)/escuelas/[id]/page.tsx` y `app/(client)/escuelas/page.tsx`: banner "Postulá a tu hijo/a" omitido con `?desde=hijos` (`useSearchParams`)
    - `app/(client)/mis-alumnos/page.tsx`: botón, títulos, leyenda, vacío con enlace a `/escuelas?desde=hijos` con `next/link`
    - `components/school/apply-modal.tsx`: tres textos nuevos, conservando "¿Cuánto es 2+2?" y su validación
    - _Requirements: 12.1, 13.1, 13.2, 13.3, 13.4, 13.5, 13.6, 13.7, 14.1, 14.2, 14.3, 14.4_

  - [x]* 4.7 Escribir pruebas de render de los textos fijos
    - Verificar el texto exacto de login, Landing, registro, Mis hijos y modal de postulación, y la ausencia del banner con `?desde=hijos`
    - _Requirements: 1.4, 1.5, 1.6, 9.1, 13.1, 13.5, 14.2_

- [x] 5. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 6. Fotos de profesores y migración 113
  - [x] 6.1 Restringir tipos de imagen en `ImageUpload` para fotos de profesores
    - Agregar prop opcional `allowGif` (por defecto `true`); con `false` usar `validatePhotoFile` y `accept="image/png,image/jpeg,image/webp"`, mostrando el error con `addToast`
    - Usar `allowGif={false}` en `components/school/teachers-tab.tsx`
    - Confirmar que quitar la foto envía `""` y `useSaveTeacher` guarda `p_photo_url` nulo
    - _Requirements: 12.7, 12.8, 12.9, 12.10_

  - [x] 6.2 Verificar el avatar con iniciales en el perfil de escuela y en el panel
    - `escuelas/[id]/page.tsx` y `teachers-tab.tsx`: foto cuando hay `photo_url`, iniciales si falta o falla la carga (`Avatar` con `name` o `MediaImage`)
    - _Requirements: 12.5, 12.6_

  - [x] 6.3 Crear `supabase/migrations/113_ajustes_textos.sql`
    - Comentario que documenta el uso del bucket existente `schools` (migración 086) y de `school_image_ok` como Guard_Foto_Profesor, sin redefinirlos
    - Corrección idempotente de "Septima" → "Séptima" y "Octaba" → "Octava" por palabra completa en `school_divisions.name`, `sport_categories.name` (saltando filas que choquen con el índice único), `schools.name` y `schools.description`, con `RAISE NOTICE` del conteo por tabla
    - Consulta de control de GIF en `logo_url`; si no hay, `UPDATE storage.buckets SET allowed_mime_types` a JPG, PNG y WebP para `schools`; si hay, omitir y avisar con `RAISE NOTICE`
    - Verificar que 113 sea la siguiente migración libre; si no, usar la siguiente
    - _Requirements: 12.2, 12.3, 12.11, 12.12, 12.13, 12.14, 18.2, 18.3_

  - [x]* 6.4 Escribir property test de la corrección de nombres
    - Crear `frontend/src/lib/school-names.ts` con la función TypeScript equivalente a la expresión de la migración (`fixSchoolName`) y su test `frontend/src/lib/school-names.test.ts`
    - **Property 9: La corrección de nombres es idempotente y completa**
    - **Validates: Requirements 12.2, 12.3**

  - [x]* 6.5 Escribir prueba SQL de `school_image_ok`
    - **Property 8: La base solo acepta fotos de la carpeta de la escuela**
    - Si es viable, verificar también 12.14: que las políticas de storage del bucket `schools` (migración 086) denieguen la subida a quien no administra la escuela (consultando `pg_policies` o probando `can_upload_school_folder`)
    - **Validates: Requirements 12.12, 12.13, 12.14**

- [x] 7. Voseo transversal y verificación final
  - [x] 7.1 Buscar formas de "tú" y mensajes en inglés
    - Buscar `tienes|puedes|quieres|necesitas|deseas|debes|Haz |Ve a |Ingresa |Selecciona |Elige |Confirma |Revisa |Intenta |Escribe |Usa |Busca |Crea |Gestiona` en `frontend/src`, `supabase/functions` y `supabase/migrations`, corrigiendo solo lo que le habla a la persona
    - Agregar a `lib/error-messages.ts` las reglas para cualquier mensaje nuevo en inglés
    - Si cambia alguna Edge Function, anotar que hay que redeployarla
    - _Requirements: 18.1, 18.4, 18.5, 18.6_

  - [x] 7.2 Compilar el frontend
    - Ejecutar `npx next build` en `frontend` y corregir errores de tipos o de lint
    - _Requirements: 18.7_

- [x] 8. Final checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Las sub-tareas con `*` son opcionales (pruebas) y se pueden omitir para un MVP.
- Cada tarea referencia requisitos específicos para trazabilidad.
- Las propiedades 1 a 9 del diseño tienen una sub-tarea cada una.
- Sin tarea de implementación, cubiertos por lo existente: 12.4 (no aplica, "Septima"/"Octaba" es un dato de la base y lo corrige 12.3 en la migración 113), 12.14 (política de storage existente de la migración 086, solo se verifica en 6.5 si es viable) y 16.5 (`cancel_booking` existente ya devuelve el 100% de lo pagado).
- El flujo del workspace exige, al implementar, commit y push a `origin` y `sportarg` tras verificar el build.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.10"] },
    { "id": 1, "tasks": ["1.2", "1.8", "1.11", "6.3"] },
    { "id": 2, "tasks": ["1.3", "1.4", "1.5", "1.6", "1.7", "1.9", "6.1", "6.4", "6.5"] },
    { "id": 3, "tasks": ["3.1", "3.3", "4.1", "4.2", "4.4", "6.2"] },
    { "id": 4, "tasks": ["3.2", "3.4", "4.6"] },
    { "id": 5, "tasks": ["3.5", "4.5"] },
    { "id": 6, "tasks": ["4.3"] },
    { "id": 7, "tasks": ["3.6", "4.7"] },
    { "id": 8, "tasks": ["7.1"] },
    { "id": 9, "tasks": ["7.2"] }
  ]
}
```
