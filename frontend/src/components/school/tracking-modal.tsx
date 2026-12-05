"use client";

// Seguimiento de un alumno para la escuela (Req. 10.4): observaciones (internas o compartidas con el
// adulto responsable) y su asistencia. Escriben administradores y profesores; edita o borra el autor
// (o un administrador).
import { Button, Chip, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader, Spinner, Switch, Textarea } from "@heroui/react";
import { useState } from "react";
import { PencilIcon, TrashIcon } from "@heroicons/react/24/outline";
import { useDeleteObservation, useSaveObservation, useStudentTracking } from "@/hooks/use-schools";
import { dayParts, formatDateTimeAr } from "@/lib/datetime";
import { ATTENDANCE_META } from "@/lib/schools";
import { useToastStore } from "@/stores/toast-store";

export function TrackingModal({ enrollmentId, studentName, canAdmin, onClose }: {
    enrollmentId: string | null; studentName: string; canAdmin: boolean; onClose: () => void
}) {
    const addToast = useToastStore((x) => x.addToast);
    const { data, isLoading } = useStudentTracking(enrollmentId);
    const save = useSaveObservation();
    const remove = useDeleteObservation();
    const [editing, setEditing] = useState<string | null>(null);
    const [body, setBody] = useState("");
    const [shared, setShared] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const reset = () => { setEditing(null); setBody(""); setShared(false); setError(null); };
    const onSave = () => {
        const t = body.trim();
        if (t.length < 1 || t.length > 1000) { setError("La observación tiene que tener entre 1 y 1000 caracteres"); return; }
        save.mutate({ enrollmentId: enrollmentId!, id: editing, body: t, shared }, {
            onSuccess: () => { addToast(shared ? "Observación guardada y compartida con el responsable" : "Observación guardada"); reset(); },
            onError: (e) => setError(e.message),
        });
    };
    const a = data?.attendance;
    const total = a ? a.present + a.absent + a.excused : 0;

    return (
        <Modal isOpen={!!enrollmentId} onClose={() => { reset(); onClose(); }} size="2xl" scrollBehavior="inside" placement="center">
            <ModalContent>
                <ModalHeader>Seguimiento · {studentName}</ModalHeader>
                <ModalBody className="gap-5">
                    {isLoading || !data ? <div className="flex justify-center py-6"><Spinner /></div> : (
                        <>
                            <section aria-labelledby="asis" className="space-y-2">
                                <h3 id="asis" className="text-sm font-semibold">Asistencia</h3>
                                {total === 0 ? <p className="text-sm text-default-500">Todavía no hay asistencias cargadas.</p> : (
                                    <>
                                        <p className="text-sm">
                                            <strong>{Math.round((a!.present / total) * 100)}%</strong> de asistencia · {a!.present} presentes, {a!.absent} ausentes, {a!.excused} justificadas
                                        </p>
                                        <div className="flex flex-wrap gap-1">
                                            {a!.items.map((x) => {
                                                const p = dayParts(x.date);
                                                return <Chip key={`${x.date}-${x.startTime}`} size="sm" variant="flat" color={ATTENDANCE_META[x.status].color}>
                                                    {p.day} {p.month} · {ATTENDANCE_META[x.status].short}</Chip>;
                                            })}
                                        </div>
                                    </>
                                )}
                            </section>
                            <section aria-labelledby="obs" className="space-y-3">
                                <h3 id="obs" className="text-sm font-semibold">Observaciones</h3>
                                <Textarea aria-label="Observación" variant="bordered" minRows={2} maxLength={1000} value={body} onValueChange={setBody}
                                    placeholder="Ej. Mejoró mucho el control de pelota" description={`${body.length}/1000`} />
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <Switch size="sm" isSelected={shared} onValueChange={setShared}><span className="text-sm">Compartir con el responsable</span></Switch>
                                    <div className="flex gap-2">
                                        {editing && <Button size="sm" variant="light" onPress={reset}>Cancelar</Button>}
                                        <Button size="sm" color="primary" isLoading={save.isPending} onPress={onSave}>{editing ? "Guardar cambios" : "Agregar"}</Button>
                                    </div>
                                </div>
                                {error && <p role="alert" className="text-sm text-danger">{error}</p>}
                                <ul className="space-y-2">
                                    {data.observations.length === 0 && <li className="text-sm text-default-500">Sin observaciones.</li>}
                                    {data.observations.map((o) => (
                                        <li key={o.id} className="rounded-xl border border-divider p-3">
                                            <p className="whitespace-pre-wrap break-words text-sm">{o.body}</p>
                                            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-default-500">
                                                <span>{o.author ?? "—"} · {formatDateTimeAr(o.createdAt)}{o.editedAt && " · editada"}</span>
                                                <Chip size="sm" variant="flat" color={o.shared ? "primary" : "default"}>{o.shared ? "Compartida" : "Interna"}</Chip>
                                                {(o.mine || canAdmin) && (
                                                    <span className="ml-auto flex gap-1">
                                                        <Button isIconOnly size="sm" variant="light" aria-label="Editar observación"
                                                            onPress={() => { setEditing(o.id); setBody(o.body); setShared(o.shared); }}><PencilIcon className="h-4 w-4" /></Button>
                                                        <Button isIconOnly size="sm" variant="light" color="danger" aria-label="Borrar observación" isDisabled={remove.isPending}
                                                            onPress={() => remove.mutate(o.id, { onSuccess: () => addToast("Observación borrada"), onError: (e) => addToast(e.message) })}>
                                                            <TrashIcon className="h-4 w-4" /></Button>
                                                    </span>
                                                )}
                                            </div>
                                        </li>
                                    ))}
                                </ul>
                            </section>
                        </>
                    )}
                </ModalBody>
                <ModalFooter><Button variant="light" onPress={() => { reset(); onClose(); }}>Cerrar</Button></ModalFooter>
            </ModalContent>
        </Modal>
    );
}
