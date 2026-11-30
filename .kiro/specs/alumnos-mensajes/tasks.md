# Alumnos y mensajes del entrenador: tareas

- [ ] 1. Migración 075: tabla `trainer_messages`, índices, RLS y `trainer_is_student`
- [ ] 2. Migración 075: RPC del entrenador (`trainer_students`, `trainer_student_messages`, `trainer_send_message`, `trainer_send_message_all`, `trainer_edit_message`, `trainer_delete_message`)
- [ ] 3. Migración 075: RPC del alumno (`my_trainer_messages`, `my_unread_trainer_messages`, `mark_trainer_messages_seen`)
- [ ] 4. Probar la migración en `BEGIN...ROLLBACK` (permisos, alumno válido/inválido, 500 caracteres, suspendido, visto/editado, admin sin acceso) y aplicarla
- [ ] 5. Regenerar tipos y crear `hooks/use-trainer-messages.ts` + `trainerMessageSchema`
- [ ] 6. Pantalla del entrenador `/dashboard/trainer/students` + ítem "Alumnos" en el menú
- [ ] 7. Pantalla del cliente `/mensajes` + acceso en navbar/bottom-nav con punto azul
- [ ] 8. `tsc`, `next build`, commit y push a `origin` y `sportarg`
- [ ] 9. Actualizar `negocio.md` y agregar la sección al plan `docs/pruebas-entrenadores.md`
