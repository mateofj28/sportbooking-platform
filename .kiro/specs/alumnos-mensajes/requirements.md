# Alumnos del entrenador y mensaje por WhatsApp: requisitos

El entrenador ve a sus alumnos y les escribe por WhatsApp desde su propio celular. La app no envía ni guarda el
mensaje: abre el chat con el texto escrito y lo manda el entrenador. No tiene costo. Todo en español (Argentina).
Depende de la spec `entrenadores`.

> Reemplaza la versión anterior (migración 075: mensajes guardados en la app, pantalla `/mensajes` del alumno y
> email). Se descartó porque el alumno no mira la app; WhatsApp sí. La API oficial de WhatsApp se descartó por
> costo: Meta cobra por mensaje iniciado por la empresa.

## Glosario

- **Alumno de un entrenador**: usuario con al menos una reserva de clase de ese entrenador en estado **Completada**
  (pagada y con la clase ya terminada). Las canceladas, las impagas y las futuras no cuentan.

## Requisitos

1. **Menú "Alumnos"**: el entrenador ve la opción "Alumnos" en el menú lateral de su panel (`/dashboard/trainer/students`).
   Los otros roles no la ven ni pueden entrar.
2. **Lista de alumnos**: nombre, foto, **teléfono**, cantidad de clases completadas y fecha de la última clase.
   No muestra DNI ni email. Se puede buscar por nombre.
3. **Escribir por WhatsApp**: desde la fila, el botón "WhatsApp" abre una ventana donde el entrenador escribe el
   mensaje (opcional, hasta 500 caracteres) y toca "Abrir WhatsApp". Se abre `wa.me` con el chat del alumno y el
   texto ya escrito; el entrenador lo envía desde su cuenta.
4. **Sin teléfono**: si el alumno no cargó teléfono, la fila dice "Sin teléfono" y el botón está deshabilitado.
5. **Formato del número**: el teléfono se guarda como `+<código> <número>`; para `wa.me` se usan solo los dígitos.
   En Argentina se agrega el `9` después del `54` si falta (celulares: `54 9 + área + número`).
6. **Privacidad**: el entrenador solo ve el teléfono de quienes son sus alumnos (lo garantiza la base:
   `trainer_students`). El admin de sede no ve nada de entrenadores. DNI y email del alumno nunca se muestran.
7. **Sin registro**: la app no guarda los mensajes, no sabe si se enviaron ni si el alumno los leyó, y el alumno
   no recibe nada dentro de la app ni por email.
8. **Un alumno por vez**: no hay "mensaje a todos" (cada link abre un solo chat).
