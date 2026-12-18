"use client";

// Seguimiento compartido para el adulto responsable (Req. 10.6): asistencia, actividades y
// observaciones que la escuela compartió, y clases suspendidas próximas. Al abrirlo se marca como visto.
import { Button, Chip, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader, Spinner } from "@heroui/react";
import { useEffect } from "react";
import { useMarkSchoolFeedSeen, useMySchoolFeed } from "@/hooks/use-schools";
import { dayParts, formatClock, formatDateTimeAr } from "@/lib/datetime";
import { ATTENDANCE_META } from "@/lib/schools";

export function FeedModal({ enrollmentId, title, onClose }: { enrollmentId: string | null; title: string; onClose: () => void }) {
    const { data, isLoading } = useMySchoolFeed(enrollmentId);
    const seen = useMarkSchoolFeedSeen();
    const { mutate: markSeen } = seen;
    useEffect(() => { if (enrollmentId) markSeen(enrollmentId); }, [enrollmentId, markSeen]);
    const a = data?.attendance;
    const total = a ? a.present + a.absent + a.excused : 0;

    return (
        <Modal isOpen={!!enrollmentId} onClose={onClose} size="2xl" scrollBehavior="inside" placement="center">
            <ModalContent>
                <ModalHeader>Seguimiento · {title}</ModalHeader>
                <ModalBody className="gap-6">
                    {isLoading || !data ? <div className="flex justify-center py-6"><Spinner /></div> : (
                        <>
                            {data.suspended.length > 0 && (
                                <section aria-labelledby="susp" className="space-y-2">
                                    <h3 id="susp" className="text-sm font-semibold">Clases suspendidas</h3>
                                    {data.suspended.map((s) => {
                                        const p = dayParts(s.date);
                                        return <p key={`${s.date}-${s.startTime}`} className="rounded-lg bg-warning/10 px-3 py-2 text-sm">
                                            <strong>{p.weekday} {p.day} {p.month}, {formatClock(s.startTime)}</strong> · {s.reason}</p>;
                                    })}
                                </section>
                            )}
                            <section aria-labelledby="asis-p" className="space-y-2">
                                <h3 id="asis-p" className="text-sm font-semibold">Asistencia</h3>
                                {total === 0 ? <p className="text-sm text-default-500">Todavía no hay asistencias cargadas.</p> : (
                                    <>
                                        <p className="text-sm"><strong>{Math.round((a!.present / total) * 100)}%</strong> · {a!.present} presentes, {a!.absent} ausentes, {a!.excused} justificadas</p>
                                        <div className="flex flex-wrap gap-1">
                                            {a!.items.map((x) => {
                                                const p = dayParts(x.date);
                                                return <Chip key={`${x.date}-${x.startTime}`} size="sm" variant="flat" color={ATTENDANCE_META[x.status].color}>{p.day} {p.month} · {ATTENDANCE_META[x.status].label}</Chip>;
                                            })}
                                        </div>
                                    </>
                                )}
                            </section>
                            <section aria-labelledby="obs-p" className="space-y-2">
                                <h3 id="obs-p" className="text-sm font-semibold">Observaciones de la escuela</h3>
                                {data.observations.length === 0 ? <p className="text-sm text-default-500">Sin observaciones compartidas.</p>
                                    : data.observations.map((o, i) => (
                                        <div key={i} className="rounded-xl border border-divider p-3">
                                            <p className="whitespace-pre-wrap break-words text-sm">{o.body}</p>
                                            <p className="mt-1 text-xs text-default-500">{o.author ?? "La escuela"} · {formatDateTimeAr(o.createdAt)}</p>
                                        </div>
                                    ))}
                            </section>
                            <section aria-labelledby="act-p" className="space-y-2">
                                <h3 id="act-p" className="text-sm font-semibold">Actividades</h3>
                                {data.activities.length === 0 ? <p className="text-sm text-default-500">Sin actividades compartidas.</p>
                                    : data.activities.map((x) => {
                                        const p = dayParts(x.date);
                                        return (
                                            <div key={`${x.date}-${x.startTime}`} className="rounded-xl bg-content1 p-3">
                                                <p className="text-xs font-medium uppercase tracking-wide text-primary">{p.weekday} {p.day} {p.month}</p>
                                                <p className="mt-1 whitespace-pre-wrap break-words text-sm">{x.text}</p>
                                            </div>
                                        );
                                    })}
                            </section>
                        </>
                    )}
                </ModalBody>
                <ModalFooter><Button variant="light" onPress={onClose}>Cerrar</Button></ModalFooter>
            </ModalContent>
        </Modal>
    );
}
