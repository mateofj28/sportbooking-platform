"use client";

// Observaciones del entrenador sobre un alumno (migración 103). Las ven el entrenador y el alumno
// (en "Mis reservas → Clases"); solo el entrenador que las escribió las edita o borra.
import { Button, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader, Spinner, Textarea } from "@heroui/react";
import { useState } from "react";
import { PencilIcon, TrashIcon } from "@heroicons/react/24/outline";
import { useDeleteStudentNote, useSaveStudentNote, useStudentNotes } from "@/hooks/use-trainer-students";
import { formatDateTimeAr } from "@/lib/datetime";
import { TRAINER_NOTE_MAX } from "@/lib/validations/trainer.schema";
import { useToastStore } from "@/stores/toast-store";

export function StudentNotesModal({ studentId, studentName, onClose }: {
    studentId: string | null; studentName: string; onClose: () => void
}) {
    const addToast = useToastStore((x) => x.addToast);
    const { data, isLoading } = useStudentNotes(studentId);
    const save = useSaveStudentNote();
    const remove = useDeleteStudentNote();
    const [editing, setEditing] = useState<string | null>(null);
    const [body, setBody] = useState("");
    const [error, setError] = useState<string | null>(null);

    const reset = () => { setEditing(null); setBody(""); setError(null); };
    const close = () => { reset(); onClose(); };
    const onSave = () => {
        const t = body.trim();
        if (t.length < 1 || t.length > TRAINER_NOTE_MAX) { setError(`La observación tiene que tener entre 1 y ${TRAINER_NOTE_MAX} caracteres`); return; }
        save.mutate({ studentId: studentId!, id: editing, body: t }, {
            onSuccess: () => { addToast("Observación guardada"); reset(); },
            onError: (e) => setError(e.message),
        });
    };

    return (
        <Modal isOpen={!!studentId} onClose={close} size="2xl" scrollBehavior="inside" placement="center">
            <ModalContent>
                <ModalHeader>Observaciones · {studentName}</ModalHeader>
                <ModalBody className="gap-3">
                    <p className="text-xs text-default-500">El alumno ve lo que escribas acá, en Mis reservas → Clases.</p>
                    <Textarea aria-label="Observación" variant="bordered" minRows={2} maxLength={TRAINER_NOTE_MAX} value={body} onValueChange={setBody}
                        placeholder="Ej. Mejoró mucho el saque" description={`${body.length}/${TRAINER_NOTE_MAX}`} />
                    <div className="flex justify-end gap-2">
                        {editing && <Button size="sm" variant="light" onPress={reset}>Cancelar</Button>}
                        <Button size="sm" color="primary" isLoading={save.isPending} onPress={onSave}>{editing ? "Guardar cambios" : "Agregar"}</Button>
                    </div>
                    {error && <p role="alert" className="text-sm text-danger">{error}</p>}
                    {isLoading ? <div className="flex justify-center py-6"><Spinner /></div> : (
                        <ul className="space-y-2">
                            {(data ?? []).length === 0 && <li className="text-sm text-default-500">Sin observaciones.</li>}
                            {(data ?? []).map((o) => (
                                <li key={o.id} className="rounded-xl border border-divider p-3">
                                    <p className="whitespace-pre-wrap break-words text-sm">{o.body}</p>
                                    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-default-500">
                                        <span>{formatDateTimeAr(o.createdAt)}{o.editedAt && " · editada"}</span>
                                        <span className="ml-auto flex gap-1">
                                            <Button isIconOnly size="sm" variant="light" aria-label="Editar observación"
                                                onPress={() => { setEditing(o.id); setBody(o.body); setError(null); }}><PencilIcon className="h-4 w-4" aria-hidden="true" /></Button>
                                            <Button isIconOnly size="sm" variant="light" color="danger" aria-label="Borrar observación" isDisabled={remove.isPending}
                                                onPress={() => remove.mutate(o.id, {
                                                    onSuccess: () => { if (editing === o.id) reset(); addToast("Observación borrada"); },
                                                    onError: (e) => addToast(e.message),
                                                })}><TrashIcon className="h-4 w-4" aria-hidden="true" /></Button>
                                        </span>
                                    </div>
                                </li>
                            ))}
                        </ul>
                    )}
                </ModalBody>
                <ModalFooter><Button variant="light" onPress={close}>Cerrar</Button></ModalFooter>
            </ModalContent>
        </Modal>
    );
}
