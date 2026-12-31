"use client";

import { use, useEffect, useState } from "react";
import { Button, Card, CardBody, CardHeader, Chip, Spinner } from "@heroui/react";
import { useRouter } from "next/navigation";
import { ArrowLeftIcon, CalendarIcon, ClockIcon, ExclamationTriangleIcon, MapPinIcon, UserIcon } from "@heroicons/react/24/outline";
import { Navbar } from "@/components/layout/navbar";
import { ConfirmModal } from "@/components/shared/confirm-modal";
import {
    useAcceptInvitation,
    useDeclineInvitation,
    useInvitationDetail,
    useLeaveInvitation,
} from "@/hooks/use-invitations";
import { formatDateAr, formatTimeAr } from "@/lib/datetime";
import { INVITATION_MESSAGES, invitationErrorMessage, invitationStatusMeta } from "@/lib/invitations";
import { useAuthStore } from "@/stores/auth-store";
import { useToastStore } from "@/stores/toast-store";

export default function InvitationDetailPage({ params }: { params: Promise<{ id: string }> }) {
    const { id } = use(params);
    const router = useRouter();
    const { isAuthenticated, isHydrated } = useAuthStore();
    const addToast = useToastStore((s) => s.addToast);
    const { data: detail, isLoading, isError } = useInvitationDetail(id);
    const accept = useAcceptInvitation();
    const decline = useDeclineInvitation();
    const leave = useLeaveInvitation();
    const [confirmLeave, setConfirmLeave] = useState(false);

    useEffect(() => {
        if (isHydrated && !isAuthenticated) router.replace("/login");
    }, [isHydrated, isAuthenticated, router]);

    if (!isHydrated || (isAuthenticated && isLoading)) {
        return <div className="flex min-h-screen items-center justify-center"><Spinner size="lg" /></div>;
    }
    if (!isAuthenticated) return null;

    const back = (
        <Button variant="light" size="sm" startContent={<ArrowLeftIcon className="h-4 w-4" />} onPress={() => router.back()} className="mb-4">
            Volver
        </Button>
    );

    if (isError || !detail) {
        return (
            <div className="flex min-h-screen flex-col bg-default-50">
                <Navbar />
                <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-6 sm:px-6">
                    {back}
                    <p className="text-center text-default-500">{INVITATION_MESSAGES.notFound}</p>
                </main>
            </div>
        );
    }

    const chip = invitationStatusMeta(detail.status, detail.revokedReason, "invitee");
    const cancelled = detail.status === "REVOKED" && detail.revokedReason === "BOOKING_CANCELLED";
    const left = detail.status === "LEFT";
    const busy = accept.isPending || decline.isPending || leave.isPending;

    const run = (
        mutation: { mutate: (v: string, o: { onSuccess?: () => void; onError?: (e: unknown) => void }) => void },
        okMessage: string,
        after?: () => void,
    ) =>
        mutation.mutate(id, {
            onSuccess: () => {
                addToast(okMessage, "success");
                after?.();
            },
            onError: (err) => {
                addToast(invitationErrorMessage(err), "error");
                after?.();
            },
        });

    return (
        <div className="flex min-h-screen flex-col bg-default-50">
            <Navbar />
            <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-6 sm:px-6">
                {back}

                <Card className="border border-divider shadow-none">
                    <CardHeader className="flex-col items-start gap-2">
                        <div className="flex w-full items-start justify-between gap-3">
                            <div>
                                <h1 className="text-xl font-bold">{cancelled ? "Reserva cancelada" : detail.facilityName}</h1>
                                {cancelled && <p className="mt-1 text-sm text-default-500">{detail.facilityName}</p>}
                                <p className="mt-1 flex items-center gap-1 text-sm text-default-500">
                                    <MapPinIcon className="h-3.5 w-3.5" aria-hidden="true" />
                                    {detail.venueName}
                                </p>
                            </div>
                            <Chip color={chip.color} variant="flat">{chip.label}</Chip>
                        </div>
                        <div className="flex flex-wrap gap-3 text-sm text-default-500">
                            <span className="flex items-center gap-1 capitalize">
                                <CalendarIcon className="h-3.5 w-3.5" aria-hidden="true" /> {formatDateAr(detail.startDatetime)}
                            </span>
                            <span className="flex items-center gap-1">
                                <ClockIcon className="h-3.5 w-3.5" aria-hidden="true" /> {formatTimeAr(detail.startDatetime)} — {formatTimeAr(detail.endDatetime)}
                            </span>
                            {detail.organizerName && (
                                <span className="flex items-center gap-1">
                                    <UserIcon className="h-3.5 w-3.5" aria-hidden="true" /> Organiza {detail.organizerName}
                                </span>
                            )}
                        </div>
                    </CardHeader>

                    {(left || detail.guests || (detail.overlap && detail.canAccept) || detail.canAccept || detail.canDecline || detail.canLeave) && (
                        <CardBody className="gap-4 pt-0">
                            {left && (
                                <div>
                                    <p className="text-sm font-semibold">Saliste de este turno</p>
                                    <p className="text-sm text-default-500">{INVITATION_MESSAGES.askAgain}</p>
                                </div>
                            )}

                            {!cancelled && detail.guests && (
                                <div>
                                    <h2 className="mb-2 text-sm font-semibold">Jugadores confirmados</h2>
                                    <ul className="space-y-1">
                                        {detail.guests.map((g, i) => (
                                            <li key={i} className="flex items-center gap-2 text-sm">
                                                <UserIcon className="h-4 w-4 text-default-500" aria-hidden="true" />
                                                <span>{g.name ?? "Jugador"}</span>
                                                {g.isOrganizer && <Chip size="sm" variant="flat" color="primary">Organiza</Chip>}
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            )}

                            {detail.canAccept && detail.overlap && (
                                <div role="alert" className="flex items-center gap-2 rounded-lg border border-warning/40 p-3 text-sm">
                                    <ExclamationTriangleIcon className="h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
                                    Ya tenés otro turno a esa hora
                                </div>
                            )}

                            {(detail.canAccept || detail.canDecline || detail.canLeave) && (
                                <div className="flex flex-col gap-2 sm:flex-row">
                                    {detail.canAccept && (
                                        <Button color="primary" isLoading={accept.isPending} isDisabled={busy} onPress={() => run(accept, "Aceptaste la invitación")}>
                                            Aceptar
                                        </Button>
                                    )}
                                    {detail.canDecline && (
                                        <Button variant="bordered" isLoading={decline.isPending} isDisabled={busy} onPress={() => run(decline, "Rechazaste la invitación")}>
                                            Rechazar
                                        </Button>
                                    )}
                                    {detail.canLeave && (
                                        <Button variant="bordered" color="danger" isDisabled={busy} onPress={() => setConfirmLeave(true)}>
                                            Salir
                                        </Button>
                                    )}
                                </div>
                            )}
                        </CardBody>
                    )}
                </Card>
            </main>

            <ConfirmModal
                isOpen={confirmLeave}
                onClose={() => setConfirmLeave(false)}
                onConfirm={() => run(leave, "Saliste del turno", () => setConfirmLeave(false))}
                title="¿Querés salir de este turno?"
                message="Vas a liberar tu lugar. Para volver a sumarte, el organizador tiene que invitarte de nuevo."
                confirmLabel="Salir"
                isLoading={leave.isPending}
            />
        </div>
    );
}
