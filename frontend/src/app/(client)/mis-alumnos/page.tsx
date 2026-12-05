"use client";

// "Mis alumnos" (adulto responsable, spec escuela-futbol Etapa 2): sus hijos, postulaciones (con lo
// retenido y la posición en lista de espera), inscripciones, cuotas pagadas y grupos de WhatsApp.
import { Avatar, Button, Card, CardBody, Chip, Spinner, useDisclosure } from "@heroui/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ChatBubbleLeftRightIcon, PencilIcon, PlusIcon, TrashIcon, UserGroupIcon } from "@heroicons/react/24/outline";
import { Navbar } from "@/components/layout/navbar";
import { ConfirmModal } from "@/components/shared/confirm-modal";
import { Credits } from "@/components/trainer/credits";
import { StudentFormModal } from "@/components/school/student-form-modal";
import {
    useDeleteStudent, useDropEnrollment, useMyStudents, useWithdrawApplication, type MyEnrollment, type MyStudent,
} from "@/hooks/use-schools";
import { formatDateShortAr } from "@/lib/datetime";
import { ENROLLMENT_STATUS_META, FEE_STATUS_META, feePeriodLabel } from "@/lib/schools";
import { formatPoints } from "@/lib/points";
import { useAuthStore } from "@/stores/auth-store";
import { useToastStore } from "@/stores/toast-store";

type Pending = { kind: "withdraw" | "drop" | "delete"; id: string; label: string; amount?: number } | null;

export default function MyStudentsPage() {
    const router = useRouter();
    const { isAuthenticated, isHydrated } = useAuthStore();
    const addToast = useToastStore((x) => x.addToast);
    const { data: students, isLoading } = useMyStudents();
    const withdraw = useWithdrawApplication();
    const drop = useDropEnrollment();
    const remove = useDeleteStudent();
    const form = useDisclosure();
    const [editing, setEditing] = useState<MyStudent | null>(null);
    const [pending, setPending] = useState<Pending>(null);

    useEffect(() => { if (isHydrated && !isAuthenticated) router.replace("/login"); }, [isHydrated, isAuthenticated, router]);

    const onConfirm = () => {
        if (!pending) return;
        const done = (msg: string) => ({ onSuccess: () => { setPending(null); addToast(msg); }, onError: (e: Error) => { setPending(null); addToast(e.message); } });
        if (pending.kind === "withdraw") withdraw.mutate(pending.id, done(`Postulación retirada: te devolvimos ${formatPoints(pending.amount ?? 0)}`));
        if (pending.kind === "drop") drop.mutate(pending.id, done("Baja confirmada"));
        if (pending.kind === "delete") remove.mutate(pending.id, done("Alumno borrado"));
    };
    const confirmText = !pending ? "" : pending.kind === "withdraw"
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
                        <h1 className="text-2xl font-bold">Mis alumnos</h1>
                        <p className="mt-1 text-sm text-default-500">Tus hijos y sus escuelas de fútbol.</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <Button as={Link} href="/escuelas" variant="bordered">Buscar escuelas</Button>
                        <Button color="primary" startContent={<PlusIcon className="h-4 w-4" />} onPress={() => { setEditing(null); form.onOpen(); }}>Agregar hijo</Button>
                    </div>
                </div>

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
                                        {s.enrollments.map((e) => <EnrollmentItem key={e.enrollmentId} e={e} student={s} onAsk={setPending} />)}
                                    </ul>
                                )}
                            </CardBody>
                        </Card>
                    ))}
            </main>
            <StudentFormModal isOpen={form.isOpen} onClose={form.onClose} student={editing}
                onSaved={() => addToast(editing ? "Datos actualizados" : "Alumno agregado")} />
            <ConfirmModal isOpen={!!pending} onClose={() => setPending(null)} onConfirm={onConfirm}
                title={pending?.kind === "withdraw" ? "Retirar postulación" : pending?.kind === "drop" ? "Dar de baja" : "Borrar alumno"}
                message={confirmText} confirmLabel="Confirmar" isLoading={withdraw.isPending || drop.isPending || remove.isPending} />
        </div>
    );
}

function EnrollmentItem({ e, student, onAsk }: { e: MyEnrollment; student: MyStudent; onAsk: (p: Pending) => void }) {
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
            {paid.length > 0 && (
                <ul className="mt-3 space-y-1 border-t border-divider pt-3 text-sm">
                    {paid.map((f) => (
                        <li key={f.feeId} className="flex items-center justify-between gap-2">
                            <span>Cuota {feePeriodLabel(f.period)}</span>
                            <span className="flex items-center gap-2"><Credits amount={f.total} />
                                <Chip size="sm" variant="flat" color={FEE_STATUS_META[f.status].color}>{FEE_STATUS_META[f.status].label}</Chip></span>
                        </li>
                    ))}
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
