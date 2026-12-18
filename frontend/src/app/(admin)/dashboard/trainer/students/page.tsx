"use client";

// Alumnos (entrenador, spec alumnos-mensajes): quienes ya completaron una clase con él.
// El mensaje se manda por WhatsApp desde el celular del propio entrenador (link wa.me): la app
// no envía ni guarda nada, y no tiene costo. El entrenador ve el teléfono de sus alumnos.
import {
    Avatar, Button, Chip, Input, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader, Spinner, Textarea,
    TableBody, TableCell, TableColumn, TableHeader, TableRow, useDisclosure,
} from "@heroui/react";
import { useState } from "react";
import { ChatBubbleLeftRightIcon, ClipboardDocumentListIcon, MagnifyingGlassIcon, PencilSquareIcon } from "@heroicons/react/24/outline";
import { DataTable } from "@/components/shared/data-table";
import { StudentNotesModal } from "@/components/trainer/student-notes-modal";
import { useTrainerStudents, type NoteKind, type TrainerStudent } from "@/hooks/use-trainer-students";
import { formatDateShortAr } from "@/lib/datetime";
import { TRAINER_MESSAGE_MAX, trainerMessageSchema } from "@/lib/validations/trainer.schema";
import { whatsappUrl } from "@/lib/whatsapp";

const fullName = (s: Pick<TrainerStudent, "firstName" | "lastName">) => `${s.firstName} ${s.lastName}`.trim();

export default function TrainerStudentsPage() {
    const [search, setSearch] = useState("");
    const { data: students, isLoading } = useTrainerStudents(search.trim());

    const modal = useDisclosure();
    const [current, setCurrent] = useState<TrainerStudent | null>(null);
    const [text, setText] = useState("");
    const [error, setError] = useState<string | null>(null);
    const [notesFor, setNotesFor] = useState<{ student: TrainerStudent; kind: NoteKind } | null>(null);

    const openStudent = (s: TrainerStudent) => {
        setCurrent(s); setText(""); setError(null); modal.onOpen();
    };

    /** Abre WhatsApp con el chat del alumno y el mensaje escrito (el texto es opcional). */
    const openWhatsapp = () => {
        if (!current) return;
        if (text.trim()) {
            const parsed = trainerMessageSchema.safeParse(text);
            if (!parsed.success) { setError(parsed.error.issues[0].message); return; }
        }
        const url = whatsappUrl(current.phone, text);
        if (!url) { setError("Este alumno no cargó su teléfono"); return; }
        setError(null);
        window.open(url, "_blank", "noopener,noreferrer");
    };

    return (
        <div className="space-y-6">
            <div>
                <h1 className="text-2xl font-bold">Alumnos</h1>
                <p className="mt-1 text-sm text-default-500">
                    Quienes ya completaron una clase con vos. Podés escribirles por WhatsApp desde tu celular
                    (por ejemplo, qué mejorar): la app abre el chat con el mensaje escrito y vos lo enviás.
                </p>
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
                            <TableColumn>Teléfono</TableColumn>
                        <TableColumn>Categoría</TableColumn>
                        <TableColumn>Clases completadas</TableColumn>
                            <TableColumn>Última clase</TableColumn>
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
                                <TableCell>{s.phone ?? <span className="text-default-400">Sin teléfono</span>}</TableCell>
                                <TableCell>
                                    {s.categories.length === 0 ? <span className="text-default-400">—</span> : (
                                        <div className="flex flex-wrap gap-1">
                                            {s.categories.map((g) => (
                                                <Chip key={g.sport} size="sm" variant="flat" color="secondary">{g.sport} · {g.names.join(", ")}</Chip>
                                            ))}
                                        </div>
                                    )}
                                </TableCell>
                                <TableCell>{s.completedClasses}</TableCell>
                                <TableCell>{formatDateShortAr(s.lastClassAt)}</TableCell>
                                <TableCell>
                                  <div className="flex flex-wrap gap-2">
                                    <Button size="sm" variant="flat" startContent={<PencilSquareIcon className="h-4 w-4" aria-hidden="true" />}
                                        onPress={() => setNotesFor({ student: s, kind: "NOTE" })}>
                                        Observaciones{s.notes > 0 ? ` (${s.notes})` : ""}
                                    </Button>
                                    <Button size="sm" variant="flat" startContent={<ClipboardDocumentListIcon className="h-4 w-4" aria-hidden="true" />}
                                        onPress={() => setNotesFor({ student: s, kind: "ACTIVITY" })}>
                                        Actividades{s.activities > 0 ? ` (${s.activities})` : ""}
                                    </Button>
                                    <Button size="sm" variant="flat" color="primary" isDisabled={!whatsappUrl(s.phone)}
                                        startContent={<ChatBubbleLeftRightIcon className="h-4 w-4" aria-hidden="true" />}
                                        onPress={() => openStudent(s)}>
                                        WhatsApp
                                    </Button>
                                  </div>
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </DataTable>
            )}

            <StudentNotesModal studentId={notesFor?.student.studentId ?? null} studentName={notesFor ? fullName(notesFor.student) : ""} kind={notesFor?.kind} onClose={() => setNotesFor(null)} />

            <Modal isOpen={modal.isOpen} onClose={modal.onClose} size="lg" scrollBehavior="inside" placement="center">
                <ModalContent>
                    <ModalHeader className="flex items-center gap-2">
                        <Avatar size="sm" src={current?.avatarUrl ?? undefined} name={current ? fullName(current) : ""} />
                        <span>{current ? fullName(current) : ""}</span>
                    </ModalHeader>
                    <ModalBody className="gap-3">
                        <Textarea
                            label="Mensaje (opcional)" variant="bordered" minRows={3} maxRows={8}
                            value={text} onValueChange={setText}
                            isInvalid={!!error} errorMessage={error}
                            description={`${text.length}/${TRAINER_MESSAGE_MAX}`}
                        />
                        <p className="text-xs text-default-500">
                            Se abre WhatsApp con este chat y el mensaje ya escrito. Lo enviás vos desde tu cuenta; la app no guarda el mensaje.
                        </p>
                    </ModalBody>
                    <ModalFooter>
                        <Button variant="light" onPress={modal.onClose}>Cerrar</Button>
                        <Button color="primary" onPress={openWhatsapp}>Abrir WhatsApp</Button>
                    </ModalFooter>
                </ModalContent>
            </Modal>
        </div>
    );
}
