"use client";

// Observaciones y actividades del entrenador sobre un alumno (migraciones 103 y 107). Las ven el entrenador y el
// alumno (en "Mis reservas → Clases"); solo el entrenador que las escribió las edita o borra.
import { Button, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader, Spinner, Textarea } from "@heroui/react";
import { useState } from "react";
import { PencilIcon, TrashIcon } from "@heroicons/react/24/outline";
import { useDeleteStudentNote, useSaveStudentNote, useStudentNotes, type NoteKind } from "@/hooks/use-trainer-students";
import { formatDateTimeAr } from "@/lib/datetime";
import { TRAINER_NOTE_MAX } from "@/lib/validations/trainer.schema";
import { useToastStore } from "@/stores/toast-store";
import { ConfirmModal } from "@/components/shared/confirm-modal";

const COPY: Record<NoteKind, { title: string; hint: string; placeholder: string; saved: string; deleted: string; empty: string; edit: string; remove: string; confirm: string }> = {
    NOTE: {
        title: "Observaciones", hint: "El alumno ve lo que escribas acá, en Mis reservas → Clases.",
        placeholder: "Ej. Mejoró mucho el saque", saved: "Observación guardada", deleted: "Observación borrada",
        empty: "Sin observaciones.", edit: "Editar observación", remove: "Borrar observación", confirm: "¿Querés borrar esta observación? Esta acción no se puede deshacer.",
    },
    ACTIVITY: {
        title: "Actividades", hint: "Escribí lo que el alumno tiene que practicar. Lo ve en Mis reservas → Clases.",
        placeholder: "Ej. Practicar 3 series de 20 saques esta semana", saved: "Actividad guardada", deleted: "Actividad borrada",
        empty: "Sin actividades.", edit: "Editar actividad", remove: "Borrar actividad", confirm: "¿Querés borrar esta actividad? Esta acción no se puede deshacer.",
    },
};

export function StudentNotesModal({ studentId, studentName, kind = "NOTE", onClose }: {
    studentId: string | null; studentName: string; kind?: NoteKind; onClose: () => void
}) {
    const t = COPY[kind];
    const addToast = useToastStore((x) => x.addToast);
    const { data, isLoading } = useStudentNotes(studentId, kind);
    const save = useSaveStudentNote();
    const remove = useDeleteStudentNote();
    const [editing, setEditing] = useState<string | null>(null);
    const [body, setBody] = useState("");
    const [error, setError] = useState<string | null>(null);
    const [toDelete, setToDelete] = useState<string | null>(null);

    const reset = () => { setEditing(null); setBody(""); setError(null); };
    const close = () => { reset(); onClose(); };
    const onSave = () => {
        const text = body.trim();
        if (text.length < 1 || text.length > TRAINER_NOTE_MAX) { setError(`Escribí entre 1 y ${TRAINER_NOTE_MAX} caracteres`); return; }
        save.mutate({ studentId: studentId!, id: editing, body: text, kind }, {
            onSuccess: () => { addToast(t.saved); reset(); },
            onError: (e) => setError(e.message),
        });
    };

    return (
        <>
        <Modal isOpen={!!studentId} onClose={close} size="2xl" scrollBehavior="inside" placement="center">
            <ModalContent>
                <ModalHeader>{t.title} · {studentName}</ModalHeader>
                <ModalBody className="gap-3">
                    <p className="text-xs text-default-500">{t.hint}</p>
                    <Textarea aria-label={t.title} variant="bordered" minRows={2} maxLength={TRAINER_NOTE_MAX} value={body} onValueChange={setBody}
                        placeholder={t.placeholder} description={`${body.length}/${TRAINER_NOTE_MAX}`} />
                    <div className="flex justify-end gap-2">
                        {editing && <Button size="sm" variant="light" onPress={reset}>Cancelar</Button>}
                        <Button size="sm" color="primary" isLoading={save.isPending} onPress={onSave}>{editing ? "Guardar cambios" : "Agregar"}</Button>
                    </div>
                    {error && <p role="alert" className="text-sm text-danger">{error}</p>}
                    {isLoading ? <div className="flex justify-center py-6"><Spinner /></div> : (
                        <ul className="space-y-2">
                            {(data ?? []).length === 0 && <li className="text-sm text-default-500">{t.empty}</li>}
                            {(data ?? []).map((o) => (
                                <li key={o.id} className="rounded-xl border border-divider p-3">
                                    <p className="whitespace-pre-wrap break-words text-sm">{o.body}</p>
                                    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-default-500">
                                        <span>{formatDateTimeAr(o.createdAt)}{o.editedAt && " · editada"}</span>
                                        <span className="ml-auto flex gap-1">
                                            <Button isIconOnly size="sm" variant="light" aria-label={t.edit}
                                                onPress={() => { setEditing(o.id); setBody(o.body); setError(null); }}><PencilIcon className="h-4 w-4" aria-hidden="true" /></Button>
                                            <Button isIconOnly size="sm" variant="light" color="danger" aria-label={t.remove} isDisabled={remove.isPending}
                                                onPress={() => setToDelete(o.id)}><TrashIcon className="h-4 w-4" aria-hidden="true" /></Button>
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
        <ConfirmModal isOpen={!!toDelete} onClose={() => setToDelete(null)} title={t.remove} message={t.confirm} confirmLabel="Sí, borrar" isLoading={remove.isPending}
                onConfirm={() => { const id = toDelete!; remove.mutate(id, {
                    onSuccess: () => { if (editing === id) reset(); addToast(t.deleted); setToDelete(null); },
                    onError: (e) => { addToast(e.message); setToDelete(null); },
                }); }} />
        </>
    );
}
