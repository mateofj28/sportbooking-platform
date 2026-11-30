"use client";

// Alumnos (entrenador, spec alumnos-mensajes): quienes ya completaron una clase con él, y los mensajes que les deja.
// Solo los ven el alumno y el entrenador que los escribió. Enviar manda además un email al alumno.
import {
    Avatar, Button, Chip, Input, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader, Spinner, Textarea,
    TableBody, TableCell, TableColumn, TableHeader, TableRow, useDisclosure,
} from "@heroui/react";
import { useState } from "react";
import { ChatBubbleLeftRightIcon, MagnifyingGlassIcon, PencilIcon, TrashIcon } from "@heroicons/react/24/outline";
import { ConfirmModal } from "@/components/shared/confirm-modal";
import { DataTable } from "@/components/shared/data-table";
import {
    useDeleteTrainerMessage, useEditTrainerMessage, useSendTrainerMessage, useStudentMessages, useTrainerStudents,
    type TrainerStudent,
} from "@/hooks/use-trainer-messages";
import { formatDateShortAr, formatDateTimeAr } from "@/lib/datetime";
import { TRAINER_MESSAGE_MAX, trainerMessageSchema } from "@/lib/validations/trainer.schema";
import { useToastStore } from "@/stores/toast-store";

const fullName = (s: Pick<TrainerStudent, "firstName" | "lastName">) => `${s.firstName} ${s.lastName}`.trim();

/** Caja de texto con contador y error; la usan "un alumno" y "a todos". */
function MessageField({ value, onChange, error, label }: { value: string; onChange: (v: string) => void; error: string | null; label: string }) {
    return (
        <Textarea
            label={label} variant="bordered" minRows={3} maxRows={8}
            value={value} onValueChange={onChange}
            isInvalid={!!error} errorMessage={error}
            description={`${value.length}/${TRAINER_MESSAGE_MAX}`}
        />
    );
}

export default function TrainerStudentsPage() {
    const addToast = useToastStore((s) => s.addToast);
    const [search, setSearch] = useState("");
    const { data: students, isLoading } = useTrainerStudents(search.trim());

    // Modal de un alumno
    const studentModal = useDisclosure();
    const [current, setCurrent] = useState<TrainerStudent | null>(null);
    const { data: history, isLoading: loadingHistory } = useStudentMessages(current?.studentId ?? null);
    const [text, setText] = useState("");
    const [error, setError] = useState<string | null>(null);
    const [editingId, setEditingId] = useState<string | null>(null);
    const [deleteId, setDeleteId] = useState<string | null>(null);

    // Modal "a todos"
    const allModal = useDisclosure();
    const [allText, setAllText] = useState("");
    const [allError, setAllError] = useState<string | null>(null);

    const send = useSendTrainerMessage();
    const edit = useEditTrainerMessage();
    const remove = useDeleteTrainerMessage();

    const openStudent = (s: TrainerStudent) => {
        setCurrent(s); setText(""); setError(null); setEditingId(null); studentModal.onOpen();
    };

    const validate = (value: string, setErr: (e: string | null) => void) => {
        const parsed = trainerMessageSchema.safeParse(value);
        if (!parsed.success) { setErr(parsed.error.issues[0].message); return null; }
        setErr(null);
        return parsed.data;
    };

    const onSubmit = () => {
        const body = validate(text, setError);
        if (!body || !current) return;
        if (editingId) {
            edit.mutate({ id: editingId, body }, {
                onSuccess: () => { setEditingId(null); setText(""); addToast("Mensaje actualizado"); },
                onError: (e) => addToast(e.message),
            });
        } else {
            send.mutate({ studentId: current.studentId, body }, {
                onSuccess: () => { setText(""); addToast(`Mensaje enviado a ${current.firstName}`); },
                onError: (e) => addToast(e.message),
            });
        }
    };

    const onSendAll = () => {
        const body = validate(allText, setAllError);
        if (!body) return;
        send.mutate({ studentId: null, body }, {
            onSuccess: (r) => { allModal.onClose(); setAllText(""); addToast(`Mensaje enviado a ${r.sent} alumno${r.sent === 1 ? "" : "s"}`); },
            onError: (e) => addToast(e.message),
        });
    };

    const total = students?.length ?? 0;

    return (
        <div className="space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <h1 className="text-2xl font-bold">Alumnos</h1>
                    <p className="mt-1 text-sm text-default-500">
                        Quienes ya completaron una clase con vos. Podés dejarles un mensaje (por ejemplo, qué mejorar): solo lo ven ellos y vos, y les llega por email.
                    </p>
                </div>
                <Button color="primary" startContent={<ChatBubbleLeftRightIcon className="h-4 w-4" />}
                    isDisabled={!search.trim() && total === 0} onPress={() => { setAllText(""); setAllError(null); allModal.onOpen(); }}>
                    Mensaje a todos
                </Button>
            </div>

            <Input
                aria-label="Buscar alumno" placeholder="Buscar por nombre" variant="bordered" className="max-w-sm"
                startContent={<MagnifyingGlassIcon className="h-4 w-4 text-default-400" />}
                value={search} onValueChange={setSearch} isClearable onClear={() => setSearch("")}
            />

            {isLoading ? (
                <div className="flex justify-center py-12"><Spinner size="lg" /></div>
            ) : (
                <DataTable aria-label="Alumnos">
                    <TableHeader>
                        <TableColumn>Alumno</TableColumn>
                        <TableColumn>Clases completadas</TableColumn>
                        <TableColumn>Última clase</TableColumn>
                        <TableColumn>Mensajes enviados</TableColumn>
                        <TableColumn>Acciones</TableColumn>
                    </TableHeader>
                    <TableBody emptyContent={search.trim() ? "Ningún alumno coincide con la búsqueda" : "Todavía no tenés alumnos: aparecen cuando completan una clase con vos"}>
                        {(students ?? []).map((s) => (
                            <TableRow key={s.studentId}>
                                <TableCell>
                                    <div className="flex items-center gap-2">
                                        <Avatar size="sm" src={s.avatarUrl ?? undefined} name={fullName(s)} />
                                        <span className="font-medium">{fullName(s)}</span>
                                    </div>
                                </TableCell>
                                <TableCell>{s.completedClasses}</TableCell>
                                <TableCell>{formatDateShortAr(s.lastClassAt)}</TableCell>
                                <TableCell>{s.messagesSent}</TableCell>
                                <TableCell>
                                    <Button size="sm" variant="flat" color="primary" onPress={() => openStudent(s)}>Mensajes</Button>
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </DataTable>
            )}

            {/* Un alumno: historial + escribir */}
            <Modal isOpen={studentModal.isOpen} onClose={studentModal.onClose} size="2xl" scrollBehavior="inside" placement="center">
                <ModalContent>
                    <ModalHeader className="flex items-center gap-2">
                        <Avatar size="sm" src={current?.avatarUrl ?? undefined} name={current ? fullName(current) : ""} />
                        <span>{current ? fullName(current) : ""}</span>
                    </ModalHeader>
                    <ModalBody className="gap-4">
                        {loadingHistory ? (
                            <div className="flex justify-center py-6"><Spinner /></div>
                        ) : (history ?? []).length === 0 ? (
                            <p className="text-sm text-default-500">Todavía no le dejaste ningún mensaje.</p>
                        ) : (
                            <ul className="space-y-3" aria-label="Mensajes enviados">
                                {(history ?? []).map((m) => (
                                    <li key={m.id} className="rounded-lg bg-content1 p-3">
                                        <p className="whitespace-pre-wrap break-words text-sm">{m.body}</p>
                                        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-default-500">
                                            <span>{formatDateTimeAr(m.createdAt)}</span>
                                            {m.editedAt && <span>· editado</span>}
                                            {m.isBatch && <span>· enviado a todos</span>}
                                            <Chip size="sm" variant="flat" color={m.seenAt ? "success" : "default"}>
                                                {m.seenAt ? `Visto ${formatDateTimeAr(m.seenAt)}` : "No visto"}
                                            </Chip>
                                            <span className="ml-auto flex gap-1">
                                                <Button isIconOnly size="sm" variant="light" aria-label="Editar mensaje"
                                                    onPress={() => { setEditingId(m.id); setText(m.body); setError(null); }}>
                                                    <PencilIcon className="h-4 w-4" />
                                                </Button>
                                                <Button isIconOnly size="sm" variant="light" color="danger" aria-label="Borrar mensaje"
                                                    onPress={() => setDeleteId(m.id)}>
                                                    <TrashIcon className="h-4 w-4" />
                                                </Button>
                                            </span>
                                        </div>
                                    </li>
                                ))}
                            </ul>
                        )}
                        <MessageField label={editingId ? "Editar mensaje" : "Nuevo mensaje"} value={text} onChange={setText} error={error} />
                        {editingId && <p className="text-xs text-default-500">Al guardar, el mensaje vuelve a figurar como "No visto".</p>}
                    </ModalBody>
                    <ModalFooter>
                        {editingId && <Button variant="light" onPress={() => { setEditingId(null); setText(""); setError(null); }}>Cancelar edición</Button>}
                        <Button variant="light" onPress={studentModal.onClose}>Cerrar</Button>
                        <Button color="primary" isLoading={send.isPending || edit.isPending} onPress={onSubmit}>
                            {editingId ? "Guardar cambios" : "Enviar"}
                        </Button>
                    </ModalFooter>
                </ModalContent>
            </Modal>

            {/* A todos */}
            <Modal isOpen={allModal.isOpen} onClose={allModal.onClose} size="lg" scrollBehavior="inside" placement="center">
                <ModalContent>
                    <ModalHeader>Mensaje a todos tus alumnos</ModalHeader>
                    <ModalBody className="gap-4">
                        <p className="text-sm text-default-500">
                            Le llega a todos tus alumnos de hoy{search.trim() ? "" : ` (${total})`}, no solo a los de la búsqueda. Cada uno recibe el suyo; los que se sumen después no lo reciben.
                        </p>
                        <MessageField label="Mensaje" value={allText} onChange={setAllText} error={allError} />
                    </ModalBody>
                    <ModalFooter>
                        <Button variant="light" onPress={allModal.onClose}>Cancelar</Button>
                        <Button color="primary" isLoading={send.isPending} onPress={onSendAll}>Enviar a todos</Button>
                    </ModalFooter>
                </ModalContent>
            </Modal>

            <ConfirmModal
                isOpen={!!deleteId}
                onClose={() => setDeleteId(null)}
                onConfirm={() => deleteId && remove.mutate(deleteId, {
                    onSuccess: () => { if (editingId === deleteId) { setEditingId(null); setText(""); } setDeleteId(null); addToast("Mensaje borrado"); },
                    onError: (e) => { setDeleteId(null); addToast(e.message); },
                })}
                title="Borrar mensaje"
                message="El alumno deja de verlo. ¿Seguro que querés borrarlo?"
                confirmLabel="Borrar"
                isLoading={remove.isPending}
            />
        </div>
    );
}
