"use client";

import { use, useEffect, useState } from "react";
import { Button, Chip } from "@heroui/react";
import { useRouter } from "next/navigation";
import { ArrowLeftIcon, EnvelopeIcon, ExclamationTriangleIcon } from "@heroicons/react/24/outline";
import { Navbar } from "@/components/layout/navbar";
import { InvitationCard, InvitationCardSkeleton, InvitationShellCard, initialsOf } from "@/components/invitations/invitation-card";
import { ConfirmModal } from "@/components/shared/confirm-modal";
import {
    useAcceptInvitation,
    useDeclineInvitation,
    useInvitationDetail,
    useLeaveInvitation,
} from "@/hooks/use-invitations";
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
        return (
            <div className="flex min-h-screen flex-col bg-default-50">
                <Navbar />
                <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-6 sm:px-6">
                    <InvitationCardSkeleton />
                </main>
            </div>
        );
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
                    <InvitationShellCard className="flex flex-col items-center gap-3 p-8 text-center">
                        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-default-100">
                            <EnvelopeIcon className="h-6 w-6 text-default-500" aria-hidden="true" />
                        </span>
                        <p className="text-sm text-default-500">{INVITATION_MESSAGES.notFound}</p>
                    </InvitationShellCard>
                </main>
            </div>
        );
    }

    const chip = invitationStatusMeta(detail.status, detail.revokedReason, "invitee");
    const cancelled = detail.status === "REVOKED" && detail.revokedReason === "BOOKING_CANCELLED";
    const left = detail.status === "LEFT";
    const busy = accept.isPending || decline.isPending || leave.isPending;
    const showGuests = !cancelled && !!detail.guests;
    const hasBody = left || showGuests || detail.canAccept || detail.canDecline || detail.canLeave;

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

                <InvitationCard
                    facilityName={detail.facilityName}
                    venueName={cancelled ? `${detail.facilityName} · ${detail.venueName}` : detail.venueName}
                    title={cancelled ? "Reserva cancelada" : undefined}
                    startDatetime={detail.startDatetime}
                    endDatetime={detail.endDatetime}
                    organizerName={detail.organizerName}
                    freeSpots={detail.freeSpots}
                    capacity={detail.capacity}
                    occupied={detail.occupied}
                    imageUrl={detail.imageUrl}
                    sportName={detail.sportName}
                    showSpots={!cancelled && !left}
                    badgeLabel={chip.label}
                    badgeColor={chip.color}
                >
                    {hasBody && (
                        <>
                            {left && (
                                <div>
                                    <p className="text-sm font-semibold">Saliste de este turno</p>
                                    <p className="text-sm text-default-500">{INVITATION_MESSAGES.askAgain}</p>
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

                            {showGuests && detail.guests && (
                                <section aria-label="Jugadores confirmados" className="border-t border-divider pt-3">
                                    <h2 className="mb-2 text-sm font-semibold">Jugadores confirmados</h2>
                                    <ul className="space-y-2">
                                        {detail.guests.map((g, i) => {
                                            const name = g.name ?? "Jugador";
                                            return (
                                                <li key={i} className="flex items-center gap-2 text-sm">
                                                    <span
                                                        aria-hidden="true"
                                                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-default-100 text-xs font-semibold"
                                                    >
                                                        {initialsOf(name)}
                                                    </span>
                                                    <span className="min-w-0 truncate">{name}</span>
                                                    {g.isOrganizer && <Chip size="sm" variant="flat" color="primary">Organiza</Chip>}
                                                </li>
                                            );
                                        })}
                                    </ul>
                                </section>
                            )}
                        </>
                    )}
                </InvitationCard>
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
