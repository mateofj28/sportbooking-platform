"use client";

// Una clase (Req. 10): asistencia (P / A / J, corregible siempre, nunca de fechas futuras), actividad
// del día (interna o compartida con los padres) y suspender o reactivar (solo administradores).
import { Button, Chip, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader, Spinner, Switch, Textarea } from "@heroui/react";
import { useEffect, useState } from "react";
import {
    useClassDetail, useMarkAttendance, useSaveActivity, useSuspendClass, type AttendanceStatus,
} from "@/hooks/use-schools";
import { dayParts, formatClock } from "@/lib/datetime";
import { ATTENDANCE_META } from "@/lib/schools";
import { useToastStore } from "@/stores/toast-store";

type Key = { divisionId: string; date: string; startTime: string };
const STATUSES: AttendanceStatus[] = ["PRESENT", "ABSENT", "EXCUSED"];

export function ClassModal({ target, onClose, canAdmin }: { target: Key | null; onClose: () => void; canAdmin: boolean }) {
    const addToast = useToastStore((x) => x.addToast);
    const { data: c, isLoading } = useClassDetail(target);
    const mark = useMarkAttendance();
    const saveActivity = useSaveActivity();
    const suspend = useSuspendClass();
    const [marks, setMarks] = useState<Record<string, AttendanceStatus>>({});
    const [activity, setActivity] = useState("");
    const [shared, setShared] = useState(false);
    const [reason, setReason] = useState("");
    const [askSuspend, setAskSuspend] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (!c) return;
        setMarks(Object.fromEntries(c.roster.filter((r) => r.status).map((r) => [r.enrollmentId, r.status!])));
        setActivity(c.activity ?? ""); setShared(c.activityShared); setReason(""); setAskSuspend(false); setError(null);
    }, [c]);

    const suspended = c?.status === "SUSPENDED";
    const hasMarks = !!c?.roster.some((r) => r.status);
    const key = target!;
    const ok = (msg: string) => ({ onSuccess: () => addToast(msg), onError: (e: Error) => setError(e.message) });
    const onSaveAttendance = () => {
        const items = Object.entries(marks).map(([enrollmentId, status]) => ({ enrollmentId, status }));
        if (items.length === 0) { setError("Marcá al menos un alumno"); return; }
        setError(null);
        mark.mutate({ ...key, items }, ok("Asistencia guardada"));
    };
    const onSaveActivity = () => {
        if (activity.length > 1000) { setError("La actividad puede tener hasta 1000 caracteres"); return; }
        setError(null);
        saveActivity.mutate({ ...key, text: activity, shared }, ok(shared && activity.trim() ? "Actividad guardada y compartida con los padres" : "Actividad guardada"));
    };
    const onSuspend = (s: boolean) => {
        if (s && (reason.trim().length < 3 || reason.trim().length > 300)) { setError("Escribí el motivo (entre 3 y 300 caracteres)"); return; }
        setError(null);
        suspend.mutate({ ...key, suspend: s, reason: s ? reason.trim() : null }, ok(s ? "Clase suspendida: les avisamos a los padres" : "Clase reactivada"));
    };
    const p = target ? dayParts(target.date) : null;

    return (
        <Modal isOpen={!!target} onClose={onClose} size="2xl" scrollBehavior="inside" placement="center">
            <ModalContent>
                <ModalHeader className="flex-col items-start gap-0.5">
                    <span>{c?.divisionName ?? "Clase"}</span>
                    {p && target && <span className="text-sm font-normal text-default-500">
                        {p.weekday} {p.day} {p.month} · {formatClock(target.startTime)}{c?.endTime ? ` a ${formatClock(c.endTime)}` : ""}</span>}
                </ModalHeader>
                <ModalBody className="gap-5">
                    {isLoading || !c ? <div className="flex justify-center py-6"><Spinner /></div> : (
                        <>
                            {suspended && (
                                <div className="rounded-lg bg-warning/10 px-3 py-2 text-sm">
                                    <strong>Suspendida.</strong> {c.suspendReason}
                                </div>
                            )}
                            <section aria-labelledby="asistencia" className="space-y-2">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <h3 id="asistencia" className="text-sm font-semibold">Asistencia</h3>
                                    {!c.isFuture && !suspended && c.roster.length > 0 && (
                                        <Button size="sm" variant="light" color="primary"
                                            onPress={() => setMarks(Object.fromEntries(c.roster.map((r) => [r.enrollmentId, "PRESENT" as AttendanceStatus])))}>
                                            Todos presentes
                                        </Button>
                                    )}
                                </div>
                                {c.isFuture ? <p className="text-sm text-default-500">La asistencia se toma el día de la clase o después.</p>
                                    : c.roster.length === 0 ? <p className="text-sm text-default-500">Ese día la división no tenía alumnos inscriptos.</p>
                                        : (
                                            <ul className="divide-y divide-divider rounded-xl border border-divider">
                                                {c.roster.map((r) => (
                                                    <li key={r.enrollmentId} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                                                        <span className="text-sm">{r.firstName} {r.lastName} <span className="text-default-400">· {r.age} años</span></span>
                                                        <div className="flex gap-1" role="radiogroup" aria-label={`Asistencia de ${r.firstName}`}>
                                                            {STATUSES.map((s) => (
                                                                <Button key={s} size="sm" isIconOnly isDisabled={suspended} aria-pressed={marks[r.enrollmentId] === s}
                                                                    aria-label={ATTENDANCE_META[s].label} title={ATTENDANCE_META[s].label}
                                                                    color={marks[r.enrollmentId] === s ? ATTENDANCE_META[s].color : "default"}
                                                                    variant={marks[r.enrollmentId] === s ? "solid" : "bordered"}
                                                                    onPress={() => setMarks({ ...marks, [r.enrollmentId]: s })}>
                                                                    {ATTENDANCE_META[s].short}
                                                                </Button>
                                                            ))}
                                                        </div>
                                                    </li>
                                                ))}
                                            </ul>
                                        )}
                                {!c.isFuture && !suspended && c.roster.length > 0 && (
                                    <div className="flex justify-end"><Button size="sm" color="primary" isLoading={mark.isPending} onPress={onSaveAttendance}>Guardar asistencia</Button></div>
                                )}
                            </section>

                            <section aria-labelledby="actividad" className="space-y-2">
                                <h3 id="actividad" className="text-sm font-semibold">Actividad del día</h3>
                                <Textarea aria-labelledby="actividad" variant="bordered" minRows={3} maxLength={1000} isDisabled={suspended}
                                    placeholder="Qué trabajaron (ej. pases cortos y control orientado)" value={activity} onValueChange={setActivity}
                                    description={c.activityBy ? `Última edición: ${c.activityBy}` : `${activity.length}/1000`} />
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <Switch size="sm" isSelected={shared} onValueChange={setShared} isDisabled={suspended}>
                                        <span className="text-sm">Compartir con los padres</span>
                                    </Switch>
                                    <Button size="sm" color="primary" variant="flat" isLoading={saveActivity.isPending} isDisabled={suspended} onPress={onSaveActivity}>Guardar actividad</Button>
                                </div>
                                {c.activityShared && <Chip size="sm" variant="flat" color="primary">Compartida con los padres</Chip>}
                            </section>

                            {canAdmin && (
                                <section aria-labelledby="suspender" className="space-y-2 border-t border-divider pt-4">
                                    <h3 id="suspender" className="text-sm font-semibold">{suspended ? "Reactivar la clase" : "Suspender la clase"}</h3>
                                    {suspended ? (
                                        <Button size="sm" variant="bordered" isLoading={suspend.isPending} onPress={() => onSuspend(false)}>Reactivar</Button>
                                    ) : hasMarks ? (
                                        <p className="text-sm text-default-500">Ya tiene asistencia tomada: no se puede suspender.</p>
                                    ) : askSuspend ? (
                                        <>
                                            <Textarea label="Motivo (lo reciben los padres por email)" variant="bordered" maxLength={300} value={reason} onValueChange={setReason} />
                                            <div className="flex gap-2">
                                                <Button size="sm" variant="light" onPress={() => setAskSuspend(false)}>Cancelar</Button>
                                                <Button size="sm" color="danger" isLoading={suspend.isPending} onPress={() => onSuspend(true)}>Suspender y avisar</Button>
                                            </div>
                                        </>
                                    ) : (
                                        <Button size="sm" variant="flat" color="danger" onPress={() => setAskSuspend(true)}>Suspender (feriado, lluvia…)</Button>
                                    )}
                                </section>
                            )}
                            {error && <p role="alert" className="text-sm text-danger">{error}</p>}
                        </>
                    )}
                </ModalBody>
                <ModalFooter><Button variant="light" onPress={onClose}>Cerrar</Button></ModalFooter>
            </ModalContent>
        </Modal>
    );
}
