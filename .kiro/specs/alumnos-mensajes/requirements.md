# Alumnos y mensajes del entrenador: requisitos

El entrenador ve a sus alumnos y les deja mensajes (ej. "hoy estuviste muy relajado, necesito que mejores tal cosa").
El alumno los lee desde la vista de cliente. Todo en español (Argentina). Depende de la spec `entrenadores`.

## Glosario

- **Alumno de un entrenador**: usuario con al menos una reserva de clase de ese entrenador en estado **Completada**
  (pagada y con la clase ya terminada). Las canceladas, las impagas y las futuras no cuentan.
- **Mensaje**: texto de hasta 500 caracteres que un entrenador escribe para un alumno.

## Requisitos

1. **Menú "Alumnos"**: el entrenador ve la opción "Alumnos" en el menú lateral de su panel (`/dashboard/trainer/students`).
   Los otros roles no la ven ni pueden entrar.
2. **Lista de alumnos**: muestra nombre, foto, cantidad de clases completadas, fecha de la última clase y cantidad de
   mensajes enviados a ese alumno. No muestra DNI, teléfono ni email. Se puede buscar por nombre.
3. **Mensaje a un alumno**: desde la fila del alumno, el entrenador abre su historial y escribe un mensaje.
   Es un historial por alumno, no ligado a una clase puntual.
4. **Mensaje a todos**: el entrenador puede enviar el mismo mensaje a todos sus alumnos de una vez. Cada alumno recibe
   su propio mensaje y lo marca como visto por separado. El destinatario se fija al enviar: alumnos futuros no lo reciben.
5. **Largo**: el mensaje no puede estar vacío ni pasar de 500 caracteres (validado en el formulario y en la base).
6. **Editar y borrar**: el entrenador puede editar o borrar sus mensajes. Un mensaje editado muestra "editado".
   Si el alumno ya lo había visto y se edita, vuelve a figurar como "no visto".
7. **Visto**: el entrenador ve, por mensaje, si el alumno lo vio y cuándo. El mensaje queda visto cuando el alumno
   abre su sección de mensajes.
8. **Vista del cliente**: sección "Mensajes de mis entrenadores" con los mensajes ordenados del más nuevo al más viejo,
   con foto y nombre del entrenador y fecha. El alumno solo lee: no responde.
9. **Aviso al alumno**: por ahora solo dentro de la app, con un punto azul sin número en el acceso a la sección
   mientras haya mensajes sin ver. No hay email.
10. **Privacidad**: solo ven un mensaje el alumno destinatario y el entrenador que lo escribió. El admin general y el
    admin de sede no lo ven ni lo pueden borrar.
11. **Permisos**: el entrenador solo escribe a sus propios alumnos (según el glosario). Un usuario que dejó de cumplir
    la condición no existe en este caso, porque una clase completada no deja de estarlo.
12. **Entrenador suspendido o dado de baja**: los mensajes se conservan y el alumno puede seguir leyéndolos.
    Un entrenador suspendido no puede escribir ni editar.
13. **Mensajes no lo son todo**: un alumno sin mensajes ve un estado vacío ("Todavía no tenés mensajes").

## Supuestos a confirmar

- El aviso al alumno (req. 9) se interpretó como "punto azul dentro de la app". Si se quiere otro canal, se ajusta.
- "Mensaje a todos" llega a los alumnos que cumplen la definición en el momento de enviar.
