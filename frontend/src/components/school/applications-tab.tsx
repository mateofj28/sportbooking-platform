"use client";

// Postulaciones (Req. 6.5–6.7, F9, F11, F32): pendientes y lista de espera en orden de llegada.
// Aprobar cobra la primera cuota con lo retenido; rechazar devuelve todo. Solo administradores deciden.
import { Button, Card, CardBody, Chip, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader, Spinner, Textarea } from "@heroui/react";
import { Select, SelectItem } from "@heroui/select";
import { useState } from "react";
import { Credits } from "@/components/trainer/credits";
import { useDecideApplication, useSchoolApplications, type SchoolApplication, type SchoolPanel } from "@/hooks/use-schools";
import { formatDateTimeAr } from "@/lib/datetime";
import { formatPoints } from "@/lib/points";
import { ENROLLMENT_STATUS_META } from "@/lib/schools";
import { useToastStore } from "@/stores/toast-store";

export function SchoolApplicationsTab({ school, canEdit }: { school: SchoolPanel; canEdit: boolean }) {
    const addToast = useToastStore((x) => x.addToast);
    const { data: apps, isLoading } = useSchoolApplications(school.schoolId);
    const decide = useDecideApplication();
    const [target, setTarget] = useState<{ app: SchoolApplication; approve: boolean } | null>(null);
    const [division, setDivision] = useState<string>("");
    const [reason, setReason] = useState("");
    const [error, setError] = useState<string | null>(null);
    const active = school.divisions.filter((d) => d.isActive);

    const open = (app: SchoolApplication, approve: boolean) => {
        setTarget({ app, approve });
        setDivision(app.requestedDivisionId && active.some((d) => d.id === app.requestedDivisionId) ? app.requestedDivisionId : active[0]?.id ?? "");
        setReason(""); setError(null);
    };
    const onDecide = () => {
        if (!target) return;
        if (target.approve && !division) { setError("Elegí la división"); return; }
        if (!target.approve && reason.trim().length > 300) { setError("El motivo puede tener hasta 300 caracteres"); return; }
        setError(null);
        decide.mutate({ enrollmentId: target.app.enrollmentId, approve: target.approve, divisionId: target.approve ? division : null, reason: target.approve ? null : reason.trim() || null }, {
            onSuccess: (r) => {
                if (r.needsCredits) { setError(`Al padre le faltan ${formatPoints(r.missing ?? 0)} para esa división. Le avisamos por email que cargue créditos.`); return; }
                setTarget(null);
                addToast(r.approved ? `Inscripción aprobada: se cobró ${formatPoints(r.charged ?? 0)}` : "Postulación rechazada: le devolvimos lo retenido");
            },
            onError: (e) => setError(e.message),
        });
    };
    const chosen = school.divisions.find((d) => d.id === division);

    if (isLoading) return <div className="flex justify-center py-8"><Spinner /></div>;
    return (
        <div className="space-y-3 pt-2">
            {(apps ?? []).length === 0 && (
                <p className="rounded-lg bg-default-100 px-4 py-6 text-center text-sm text-default-500">No hay postulaciones pendientes.</p>
            )}
            {(apps ?? []).map((a, i) => (
                <Card key={a.enrollmentId} shadow="none" className="bg-content1">
                    <CardBody className="gap-3 p-4">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                            <div>
                                <p className="font-semibold">{a.student.firstName} {a.student.lastName} <span className="font-normal text-default-500">· {a.student.age} años</span></p>
                                <p className="text-xs text-default-500">
                                    Pide {a.requestedDivisionName ?? "—"} · {formatDateTimeAr(a.requestedAt)} · retenido <Credits amount={a.holdAmount} />
                                </p>
                            </div>
                            <Chip size="sm" variant="flat" color={ENROLLMENT_STATUS_META[a.status].color}>
                                {ENROLLMENT_STATUS_META[a.status].label}{a.status === "WAITLIST" ? ` · #${i + 1 - (apps ?? []).filter((x) => x.status === "PENDING").length}` : ""}
                            </Chip>
                        </div>
                        <dl className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-2">
                            <div><dt className="inline text-default-500">DNI: </dt><dd className="inline">{a.student.dni}</dd></div>
                            <div><dt className="inline text-default-500">Emergencia: </dt><dd className="inline">{a.student.emergencyName} ({a.student.emergencyPhone})</dd></div>
                            <div><dt className="inline text-default-500">Responsable: </dt><dd className="inline">{a.guardian.name}</dd></div>
                            <div><dt className="inline text-default-500">Contacto: </dt><dd className="inline">{[a.guardian.email, a.guardian.phone].filter(Boolean).join(" · ")}</dd></div>
                            {a.answers.map((x) => (
                                <div key={x.question} className="sm:col-span-2"><dt className="inline text-default-500">{x.question}: </dt><dd className="inline">{x.answer}</dd></div>
                            ))}
                        </dl>
                        {canEdit && (
                            <div className="flex justify-end gap-2 border-t border-divider pt-3">
                                <Button size="sm" variant="light" color="danger" onPress={() => open(a, false)}>Rechazar</Button>
                                <Button size="sm" color="primary" onPress={() => open(a, true)}>Aprobar</Button>
                            </div>
                        )}
                    </CardBody>
                </Card>
            ))}

            <Modal isOpen={!!target} onClose={() => setTarget(null)} placement="center">
                <ModalContent>
                    <ModalHeader>{target?.approve ? "Aprobar inscripción" : "Rechazar postulación"}</ModalHeader>
                    <ModalBody className="gap-3">
                        {target?.approve ? (
                            <>
                                <Select label="División" variant="bordered" disallowEmptySelection selectedKeys={division ? [division] : []}
                                    onSelectionChange={(k: any) => setDivision(String(Array.from(k)[0]))}>
                                    {active.map((d) => <SelectItem key={d.id} textValue={d.name}>{d.name} · {formatPoints(d.finalFee)}/mes · cupo {d.capacity}</SelectItem>)}
                                </Select>
                                <p className="text-sm text-default-500">
                                    Se cobra la primera cuota del mes con lo retenido ({formatPoints(target.app.holdAmount)})
                                    {school.firstFeeMode === "PRORATED" ? ", proporcional a los días que quedan" : ", mes completo"}.
                                    {chosen && chosen.finalFee > target.app.holdAmount && " Esa división es más cara: la diferencia sale del saldo del padre."}
                                </p>
                            </>
                        ) : (
                            <>
                                <Textarea label="Motivo (opcional, lo ve el padre)" variant="bordered" maxLength={300} value={reason} onValueChange={setReason} />
                                <p className="text-sm text-default-500">Le devolvemos al padre los {formatPoints(target?.app.holdAmount ?? 0)} retenidos.</p>
                            </>
                        )}
                        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
                    </ModalBody>
                    <ModalFooter>
                        <Button variant="light" onPress={() => setTarget(null)}>Cancelar</Button>
                        <Button color={target?.approve ? "primary" : "danger"} isLoading={decide.isPending} onPress={onDecide}>
                            {target?.approve ? "Aprobar" : "Rechazar"}
                        </Button>
                    </ModalFooter>
                </ModalContent>
            </Modal>
        </div>
    );
}
