"use client";

// Solo admin general (F13, F16): comisión de la escuela, modo de la primera cuota y suspensión.
import { Button, Card, CardBody, Input, Radio, RadioGroup, Textarea } from "@heroui/react";
import { useEffect, useState } from "react";
import { useSetSchoolMoney, useSetSchoolStatus, type FirstFeeMode, type SchoolPanel } from "@/hooks/use-schools";
import { FIRST_FEE_MODE_LABEL, SCHOOL_LIMITS } from "@/lib/schools";
import { useToastStore } from "@/stores/toast-store";

export function SchoolAdminTab({ school }: { school: SchoolPanel }) {
    const addToast = useToastStore((x) => x.addToast);
    const money = useSetSchoolMoney();
    const status = useSetSchoolStatus();
    const [pct, setPct] = useState("");
    const [mode, setMode] = useState<FirstFeeMode>("FULL");
    const [reason, setReason] = useState("");
    const [error, setError] = useState<string | null>(null);
    const suspended = school.status === "SUSPENDED";

    useEffect(() => { setPct(String(Number(school.commissionPercent))); setMode(school.firstFeeMode); }, [school]);

    const onMoney = () => {
        const n = Number(pct);
        if (!Number.isFinite(n) || n < 1 || n > 100) { setError("La comisión tiene que estar entre 1 y 100"); return; }
        setError(null);
        money.mutate({ schoolId: school.schoolId, commission: n, firstFeeMode: mode }, {
            onSuccess: () => addToast("Comisión y primera cuota guardadas"), onError: (e) => setError(e.message),
        });
    };
    const onStatus = () => {
        const r = reason.trim();
        if (!suspended && (r.length < SCHOOL_LIMITS.suspendReasonMin || r.length > SCHOOL_LIMITS.suspendReasonMax)) {
            setError(`Escribí el motivo (${SCHOOL_LIMITS.suspendReasonMin} a ${SCHOOL_LIMITS.suspendReasonMax} caracteres)`); return;
        }
        setError(null);
        status.mutate({ schoolId: school.schoolId, suspend: !suspended, reason: suspended ? null : r }, {
            onSuccess: () => { setReason(""); addToast(suspended ? "Escuela reactivada: queda en borrador" : "Escuela suspendida"); },
            onError: (e) => setError(e.message),
        });
    };

    return (
        <div className="max-w-2xl space-y-4 pt-2">
            <Card shadow="none" className="bg-content1">
                <CardBody className="gap-4 p-5">
                    <h3 className="font-semibold">Dinero</h3>
                    <Input type="number" label="Comisión de SportBooking (%)" variant="bordered" min={1} max={100} className="max-w-xs"
                        value={pct} onValueChange={(v) => setPct(v.replace(/[^\d.]/g, "").slice(0, 6))}
                        description="Se suma a la cuota: el padre paga cuota + comisión. Rige para cuotas nuevas." />
                    <RadioGroup label="Primera cuota (si se aprueba a mitad de mes)" value={mode} onValueChange={(v) => setMode(v as FirstFeeMode)}>
                        {(["FULL", "PRORATED"] as FirstFeeMode[]).map((m) => <Radio key={m} value={m}>{FIRST_FEE_MODE_LABEL[m]}</Radio>)}
                    </RadioGroup>
                    <div><Button color="primary" isLoading={money.isPending} onPress={onMoney}>Guardar</Button></div>
                </CardBody>
            </Card>
            <Card shadow="none" className={suspended ? "border-success/30" : "border-danger-200"}>
                <CardBody className="gap-3 p-5">
                    <h3 className="font-semibold">{suspended ? "Reactivar escuela" : "Suspender escuela"}</h3>
                    <p className="text-sm text-default-500">
                        {suspended ? "Vuelve a borrador: la escuela la tiene que publicar de nuevo."
                            : "Deja de verse para los clientes y no recibe postulaciones. La escuela ve el motivo."}
                    </p>
                    {!suspended && (
                        <Textarea label="Motivo" variant="bordered" isRequired maxLength={SCHOOL_LIMITS.suspendReasonMax}
                            value={reason} onValueChange={setReason} />
                    )}
                    <div>
                        <Button color={suspended ? "primary" : "danger"} variant={suspended ? "solid" : "flat"}
                            isLoading={status.isPending} onPress={onStatus}>{suspended ? "Reactivar" : "Suspender"}</Button>
                    </div>
                </CardBody>
            </Card>
            {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        </div>
    );
}
