"use client";

// "Mis hijos" (antes "Mis alumnos"; adulto responsable, spec escuela-futbol Etapa 2): sus hijos, postulaciones (con lo
// retenido y la posición en lista de espera), inscripciones, cuotas pagadas y grupos de WhatsApp.
import { Avatar, Button, Card, CardBody, Chip, Spinner, Switch, useDisclosure } from "@heroui/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ChatBubbleLeftRightIcon, ExclamationTriangleIcon, PencilIcon, PlusIcon, TrashIcon, UserGroupIcon } from "@heroicons/react/24/outline";
import { Navbar } from "@/components/layout/navbar";
import { ConfirmModal } from "@/components/shared/confirm-modal";
import { Credits } from "@/components/trainer/credits";
import { StudentFormModal } from "@/components/school/student-form-modal";
import { FeedModal } from "@/components/school/feed-modal";
import {
    useDeleteStudent, useDropEnrollment, useMySchoolAlerts, useMyStudents, usePaySchoolFee, useSetSchoolAutoPay,
    useWithdrawApplication, type MyEnrollment, type MyStudent,
} from "@/hooks/use-schools";
import { useMyBalance } from "@/hooks/use-wallet";
import { formatDateShortAr } from "@/lib/datetime";
import { ENROLLMENT_STATUS_META, FEE_STATUS_META, feePeriodLabel } from "@/lib/schools";
import { formatPoints } from "@/lib/points";
import { useAuthStore } from "@/stores/auth-store";
import { useToastStore } from "@/stores/toast-store";

type Pending = { kind: "withdraw" | "drop" | "delete" | "pay"; id: string; label: string; amount?: number } | null;

export default function MyStudentsPage() {
    const router = useRouter();
    const { isAuthenticated, isHydrated } = useAuthStore();
    const addToast = useToastStore((x) => x.addToast);
    const { data: students, isLoading } = useMyStudents();
    const withdraw = useWithdrawApplication();
    const drop = useDropEnrollment();
    const remove = useDeleteStudent();
    const pay = usePaySchoolFee();
    const { data: alerts } = useMySchoolAlerts();
    const { data: balance = 0 } = useMyBalance();
    const form = useDisclosure();
    const [editing, setEditing] = useState<MyStudent | null>(null);
    const [pending, setPending] = useState<Pending>(null);
    const [feed, setFeed] = useState<{ id: string; title: string } | null>(null);

    useEffect(() => { if (isHydrated && !isAuthenticated) router.replace("/login"); }, [isHydrated, isAuthenticated, router]);

    const onConfirm = () => {
        if (!pending) return;
        const done = (msg: string) => ({ onSuccess: () => { setPending(null); addToast(msg); }, onError: (e: Error) => { setPending(null); addToast(e.message); } });
        if (pending.kind === "withdraw") withdraw.mutate(pending.id, done(`Postulación retirada: te devolvimos ${formatPoints(pending.amount ?? 0)}`));
        if (pending.kind === "drop") drop.mutate(pending.id, done("Baja confirmada"));
        if (pending.kind === "delete") remove.mutate(pending.id, done("Alumno borrado"));
        if (pending.kind === "pay") pay.mutate({ feeId: pending.id, expected: pending.amount ?? 0 }, done(`Cuota pagada: ${formatPoints(pending.amount ?? 0)}`));
    };
    const confirmText = !pending ? "" : pending.kind === "pay"
        ? `Pagás la ${pending.label} con ${formatPoints(pending.amount ?? 0)} de tu saldo (tenés ${formatPoints(balance)}). La cuota no tiene devolución.`
        : pending.kind === "withdraw"
        ? `Se retira la postulación de ${pending.label} y te devolvemos los ${formatPoints(pending.amount ?? 0)} retenidos.`
        : pending.kind === "drop"
            ? `${pending.label} deja de estar inscripto. La cuota ya pagada no se devuelve.`
            : `Se borra ${pending.label} de tus alumnos.`;

    return (
        <div className="flex min-h-screen flex-col">
            <Navbar />
            <main className="mx-auto w-full max-w-4xl flex-1 space-y-6 px-4 py-6 sm:px-6 sm:py-8">
                <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                        <p className="text-xs font-medium text-default-500">Escuela de fútbol</p>
                        <h1 className="text-2xl font-bold">Mis hijos</h1>
                        <p className="mt-1 text-sm text-default-500">Inscribí a tus hijos en una escuela y seguí sus cuotas, asistencia y novedades.</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <Button as={Link} href="/escuelas" variant="bordered">Buscar escuelas</Button>
                        <Button color="primary" startContent={<PlusIcon className="h-4 w-4" />} onPress={() => { setEditing(null); form.onOpen(); }}>Agregar hijo</Button>
                    </div>
                </div>

                {alerts && (alerts.due > 0 || alerts.overdue > 0) && (
                    <Card shadow="none" className={alerts.overdue > 0 ? "border-danger-200 bg-danger-50" : "border-warning/40"} role="status">
                        <CardBody className="flex-row items-start gap-3 p-4 text-sm">
                            <ExclamationTriangleIcon className={`h-5 w-5 shrink-0 ${alerts.overdue > 0 ? "text-danger" : "text-warning"}`} aria-hidden="true" />
                            <p>
                                {alerts.overdue > 0
                                    ? <><strong>Tenés {alerts.overdue} {alerts.overdue === 1 ? "cuota vencida" : "cuotas vencidas"}.</strong> Tu hijo figura como &quot;No está al día&quot;. </>
                                    : <><strong>Tenés {alerts.due} {alerts.due === 1 ? "cuota por pagar" : "cuotas por pagar"}</strong> (se pagan del 1 al 10). </>}
                                Total: {formatPoints(alerts.total)}. Pagalas abajo{balance < alerts.total ? " (cargá créditos: tu saldo no alcanza)" : ""}.
                            </p>
                        </CardBody>
                    </Card>
                )}

                {isLoading ? <div className="flex justify-center py-12"><Spinner size="lg" /></div>
                    : (students ?? []).length === 0 ? (
                        <div className="rounded-xl border border-divider py-12 text-center">
                            <UserGroupIcon className="mx-auto h-10 w-10 text-default-300" aria-hidden="true" />
                            <p className="mt-3 text-default-500">Todavía no cargaste a tus hijos.</p>
                        </div>
                    ) : students!.map((s) => (
                        <Card key={s.studentId} shadow="none" className="bg-content1">
                            <CardBody className="gap-4 p-5">
                                <div className="flex flex-wrap items-start justify-between gap-3">
                                    <div className="flex items-center gap-3">
                                        <Avatar name={`${s.firstName} ${s.lastName}`} />
                                        <div>
                                            <p className="text-base font-semibold">{s.firstName} {s.lastName}</p>
                                            <p className="text-xs text-default-500">{s.age} años · DNI {s.dni} · Emergencia: {s.emergencyName} ({s.emergencyPhone})</p>
                                        </div>
                                    </div>
                                    <div className="flex gap-1">
                                        <Button size="sm" variant="light" color="primary" isIconOnly aria-label="Editar" onPress={() => { setEditing(s); form.onOpen(); }}><PencilIcon className="h-4 w-4" /></Button>
                                        {s.enrollments.length === 0 && (
                                            <Button size="sm" variant="light" color="danger" isIconOnly aria-label="Borrar"
                                                onPress={() => setPending({ kind: "delete", id: s.studentId, label: s.firstName })}><TrashIcon className="h-4 w-4" /></Button>
                                        )}
                                    </div>
                                </div>
                                {s.enrollments.length === 0 ? (
                                    <p className="text-sm text-default-500">Sin escuelas todavía. <Link href="/escuelas" className="text-primary">Buscá una</Link> y postulalo.</p>
                                ) : (
                                    <ul className="space-y-3">
                                            {s.enrollments.map((e) => <EnrollmentItem key={e.enrollmentId} e={e} student={s} onAsk={setPending}
                                                onFeed={(id, title) => setFeed({ id, title })} />)}
                                    </ul>
                                )}
                            </CardBody>
                        </Card>
                    ))}
            </main>
            <FeedModal enrollmentId={feed?.id ?? null} title={feed?.title ?? ""} onClose={() => setFeed(null)} />
            <StudentFormModal isOpen={form.isOpen} onClose={form.onClose} student={editing}
                onSaved={() => addToast(editing ? "Datos actualizados" : "Alumno agregado")} />
            <ConfirmModal isOpen={!!pending} onClose={() => setPending(null)} onConfirm={onConfirm}
                title={pending?.kind === "pay" ? "Pagar cuota" : pending?.kind === "withdraw" ? "Retirar postulación" : pending?.kind === "drop" ? "Dar de baja" : "Borrar alumno"}
                message={confirmText} confirmLabel={pending?.kind === "pay" ? "Pagar" : "Confirmar"}
                isLoading={withdraw.isPending || drop.isPending || remove.isPending || pay.isPending} />
        </div>
    );
}

function EnrollmentItem({ e, student, onAsk, onFeed }: {
    e: MyEnrollment; student: MyStudent; onAsk: (p: Pending) => void; onFeed: (id: string, title: string) => void
}) {
    const meta = ENROLLMENT_STATUS_META[e.status];
    const open = e.status === "PENDING" || e.status === "WAITLIST";
    const paid = e.fees.filter((f) => f.status !== "VOID");
    return (
        <li className="rounded-xl border border-divider p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                    <Avatar size="sm" radius="lg" src={e.schoolLogoUrl ?? undefined} name={e.schoolName} />
                    <div className="min-w-0">
                        <Link href={`/escuelas/${e.schoolId}`} className="font-medium text-foreground hover:text-primary">{e.schoolName}</Link>
                        <p className="text-xs text-default-500">{e.divisionName ?? e.requestedDivisionName ?? ""} · desde {formatDateShortAr(e.requestedAt)}</p>
                    </div>
                </div>
                <Chip size="sm" variant="flat" color={meta.color}>
                    {meta.label}{e.status === "WAITLIST" && e.waitlistPosition ? ` · puesto ${e.waitlistPosition}` : ""}
                </Chip>
            </div>

            {open && (
                <p className="mt-3 text-sm text-default-500">
                    Tenés <Credits amount={e.holdAmount} className="font-semibold" /> retenidos hasta que la escuela decida.
                    Si no lo aprueban, te los devolvemos.
                </p>
            )}
            {e.status === "REJECTED" && (
                <p className="mt-3 text-sm text-default-500">No lo aprobaron{e.rejectReason ? `: ${e.rejectReason}` : ""}. Te devolvimos lo retenido.</p>
            )}
            {e.status === "ACTIVE" && (e.whatsappSchool || e.whatsappDivision) && (
                <div className="mt-3 flex flex-wrap gap-2">
                    {e.whatsappDivision && <Button as="a" href={e.whatsappDivision} target="_blank" rel="noopener noreferrer" size="sm" variant="flat" color="success"
                        startContent={<ChatBubbleLeftRightIcon className="h-4 w-4" aria-hidden="true" />}>Grupo de {e.divisionName}</Button>}
                    {e.whatsappSchool && <Button as="a" href={e.whatsappSchool} target="_blank" rel="noopener noreferrer" size="sm" variant="flat" color="success"
                        startContent={<ChatBubbleLeftRightIcon className="h-4 w-4" aria-hidden="true" />}>Grupo general</Button>}
                </div>
            )}
            {e.status === "ACTIVE" && <AutoPaySwitch e={e} />}
            {(e.status === "ACTIVE" || e.status === "DROPPED") && (
                <Button size="sm" variant="bordered" className="mt-3" onPress={() => onFeed(e.enrollmentId, `${student.firstName} · ${e.schoolName}`)}>
                    Ver seguimiento (asistencia y observaciones)
                </Button>
            )}
            {paid.length > 0 && (
                <ul className="mt-3 space-y-2 border-t border-divider pt-3 text-sm">
                    {paid.map((f) => {
                        const unpaid = f.status === "PENDING" || f.status === "OVERDUE";
                        return (
                            <li key={f.feeId} className="flex flex-wrap items-center justify-between gap-2">
                                <span>Cuota {feePeriodLabel(f.period)}{unpaid && <span className="text-xs text-default-500"> · vence {formatDateShortAr(`${f.dueDate}T12:00:00-03:00`)}</span>}</span>
                                <span className="flex items-center gap-2">
                                    <Credits amount={f.total} />
                                    <Chip size="sm" variant="flat" color={FEE_STATUS_META[f.status].color}>{FEE_STATUS_META[f.status].label}</Chip>
                                    {unpaid && (
                                        <Button size="sm" color="primary" variant={f.status === "OVERDUE" ? "solid" : "flat"}
                                            onPress={() => onAsk({ kind: "pay", id: f.feeId, label: `cuota de ${feePeriodLabel(f.period)} de ${student.firstName}`, amount: f.total })}>
                                            Pagar
                                        </Button>
                                    )}
                                </span>
                            </li>
                        );
                    })}
                </ul>
            )}
            {(open || e.status === "ACTIVE") && (
                <div className="mt-3 flex justify-end">
                    {open ? (
                        <Button size="sm" variant="light" color="danger"
                            onPress={() => onAsk({ kind: "withdraw", id: e.enrollmentId, label: student.firstName, amount: e.holdAmount })}>Retirar postulación</Button>
                    ) : (
                        <Button size="sm" variant="light" color="danger"
                            onPress={() => onAsk({ kind: "drop", id: e.enrollmentId, label: student.firstName })}>Dar de baja</Button>
                    )}
                </div>
            )}
        </li>
    );
}

/** Cobro automático de la cuota (F14): se descuenta del saldo del 1 al 10; si no alcanza, se reintenta. */
function AutoPaySwitch({ e }: { e: MyEnrollment }) {
    const addToast = useToastStore((x) => x.addToast);
    const set = useSetSchoolAutoPay();
    return (
        <div className="mt-3 rounded-lg bg-default-100 px-3 py-2">
            <Switch size="sm" isSelected={e.autoPay} isDisabled={set.isPending}
                onValueChange={(v) => set.mutate({ enrollmentId: e.enrollmentId, autoPay: v }, {
                    onSuccess: () => addToast(v ? "Cobro automático activado" : "Cobro automático desactivado: pagás cada cuota con el botón Pagar"),
                    onError: (err) => addToast(err.message),
                })}>
                <span className="text-sm">Cobro automático de la cuota</span>
            </Switch>
            <p className="mt-1 text-xs text-default-500">
                {e.autoPay ? "La descontamos de tu saldo del 1 al 10 de cada mes. Si no alcanza, te avisamos." : "Te avisamos cada mes y la pagás vos (del 1 al 10)."}
            </p>
        </div>
    );
}
