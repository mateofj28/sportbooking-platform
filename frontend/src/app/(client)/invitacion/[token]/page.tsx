"use client";

import { use, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@heroui/react";
import { ExclamationTriangleIcon, InformationCircleIcon, LinkSlashIcon, TrophyIcon } from "@heroicons/react/24/outline";
import { Navbar } from "@/components/layout/navbar";
import { ConfirmModal } from "@/components/shared/confirm-modal";
import {
    InvitationCard,
    InvitationCardSkeleton,
    InvitationShellCard,
} from "@/components/invitations/invitation-card";
import {
    useAcceptByToken,
    useDeclineByToken,
    useInvitationByToken,
    useLeaveInvitation,
} from "@/hooks/use-invitations";
import {
    INVITATION_MESSAGES,
    invitationErrorMessage,
    invitationStatusMeta,
    isPlausibleToken,
} from "@/lib/invitations";
import { withNext } from "@/lib/redirect";
import { useAuthStore } from "@/stores/auth-store";
import { useToastStore } from "@/stores/toast-store";

function Shell({ children }: { children: React.ReactNode }) {
    return (
        <div className="flex min-h-screen flex-col bg-background">
            <Navbar />
            <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center px-4 py-8 sm:px-6">
                {children}
            </main>
        </div>
    );
}

function Unavailable() {
    return (
        <Shell>
            <InvitationShellCard>
                <div className="flex flex-col items-center gap-4 p-6 text-center sm:p-8">
                    <div className="flex h-14 w-14 items-center justify-center rounded-full bg-default-100">
                        <LinkSlashIcon className="h-7 w-7 text-default-500" aria-hidden="true" />
                    </div>
                    <p role="status" className="text-lg font-semibold">{INVITATION_MESSAGES.linkUnavailable}</p>
                    <Button as={Link} href="/bookings" variant="bordered">Ir a Mis reservas</Button>
                </div>
            </InvitationShellCard>
        </Shell>
    );
}

function LoadingShell() {
    return (
        <Shell>
            <InvitationCardSkeleton />
        </Shell>
    );
}

function InfoBand({ tone, children }: { tone: "info" | "warning"; children: React.ReactNode }) {
    const Icon = tone === "warning" ? ExclamationTriangleIcon : InformationCircleIcon;
    const cls = tone === "warning" ? "border-warning/40 bg-warning/10" : "border-divider bg-default-100";
    const iconCls = tone === "warning" ? "text-warning" : "text-default-500";
    return (
        <div role={tone === "warning" ? "alert" : "status"} className={`flex items-start gap-2 rounded-lg border p-3 text-sm ${cls}`}>
            <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${iconCls}`} aria-hidden="true" />
            <div>{children}</div>
        </div>
    );
}

export default function InvitationByTokenPage({ params }: { params: Promise<{ token: string }> }) {
    const { token } = use(params);
    const plausible = isPlausibleToken(token);
    const router = useRouter();
    const { isAuthenticated, isHydrated } = useAuthStore();
    const addToast = useToastStore((s) => s.addToast);
    const { data, isLoading, error } = useInvitationByToken(token, plausible && isHydrated && isAuthenticated);
    const accept = useAcceptByToken();
    const decline = useDeclineByToken();
    const leave = useLeaveInvitation();
    const [confirmLeave, setConfirmLeave] = useState(false);

    if (!plausible) return <Unavailable />;

    if (!isHydrated) return <LoadingShell />;

    if (!isAuthenticated) {
        const next = `/invitacion/${token}`;
        return (
            <Shell>
                <InvitationShellCard>
                    <div className="flex flex-col gap-5 p-6 sm:p-8">
                        <div className="flex items-center gap-3">
                            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#2F54D6]">
                                <TrophyIcon className="h-6 w-6 text-white" aria-hidden="true" />
                            </div>
                            <span className="text-lg font-bold">SportBooking</span>
                        </div>
                        <div className="flex flex-col gap-2">
                            <h1 className="text-2xl font-bold">Te invitaron a jugar</h1>
                            <p className="text-sm text-default-500">Iniciá sesión o registrate para ver la invitación.</p>
                        </div>
                        <div className="flex flex-col gap-2">
                            <Button as={Link} href={withNext("/login", next)} color="primary">Iniciar sesión</Button>
                            <Button as={Link} href={withNext("/register", next)} variant="bordered">Registrarme</Button>
                        </div>
                    </div>
                </InvitationShellCard>
            </Shell>
        );
    }

    if (isLoading) return <LoadingShell />;

    if (error) {
        if ((error as Error & { code?: string }).code === "IV010") return <Unavailable />;
        return (
            <Shell>
                <InvitationShellCard>
                    <div className="flex flex-col items-center gap-4 p-6 text-center sm:p-8">
                        <div className="flex h-14 w-14 items-center justify-center rounded-full bg-default-100">
                            <ExclamationTriangleIcon className="h-7 w-7 text-danger" aria-hidden="true" />
                        </div>
                        <p role="alert" className="text-danger">{invitationErrorMessage(error)}</p>
                    </div>
                </InvitationShellCard>
            </Shell>
        );
    }

    if (!data || !data.available) return <Unavailable />;

    const info = data;
    const status = info.myStatus;
    const chip = status ? invitationStatusMeta(status, null, "invitee") : null;
    const busy = accept.isPending || decline.isPending || leave.isPending;
    const revoked = status === "REVOKED";
    const left = status === "LEFT";

    const onAccept = () =>
        accept.mutate(token, {
            onSuccess: () => {
                addToast("Aceptaste la invitación", "success");
                router.push("/bookings?tab=invitaciones");
            },
            onError: (err) => addToast(invitationErrorMessage(err), "error"),
        });

    const onDecline = () =>
        decline.mutate(token, {
            onSuccess: () => addToast("Rechazaste la invitación", "success"),
            onError: (err) => addToast(invitationErrorMessage(err), "error"),
        });

    const onLeave = () => {
        if (!info.invitationId) return;
        leave.mutate(info.invitationId, {
            onSuccess: () => {
                setConfirmLeave(false);
                addToast("Saliste del turno", "success");
            },
            onError: (err) => {
                setConfirmLeave(false);
                addToast(invitationErrorMessage(err), "error");
            },
        });
    };

    const hasActions = !info.isOwner && (info.canAccept || info.canDecline || info.canLeave);
    const hasBottom =
        info.isOwner || (!info.isOwner && (left || revoked || (info.canAccept && info.overlap) || hasActions));

    return (
        <Shell>
            <InvitationCard
                facilityName={info.facilityName}
                venueName={info.venueName}
                startDatetime={info.startDatetime}
                endDatetime={info.endDatetime}
                organizerName={info.organizerName}
                freeSpots={info.freeSpots}
                capacity={info.capacity}
                occupied={info.occupied}
                imageUrl={info.imageUrl}
                sportName={info.sportName}
                badgeLabel={chip && !info.isOwner ? chip.label : "Invitación"}
                badgeColor={chip && !info.isOwner ? chip.color : "primary"}
            >
                {hasBottom && (
                    <>
                        {info.isOwner && <InfoBand tone="info"><span className="font-semibold">{INVITATION_MESSAGES.ownBooking}</span></InfoBand>}

                        {!info.isOwner && left && (
                            <InfoBand tone="info">
                                <p className="font-semibold">Saliste de este turno</p>
                                <p className="text-default-500">{INVITATION_MESSAGES.askAgain}</p>
                            </InfoBand>
                        )}

                        {!info.isOwner && revoked && (
                            <InfoBand tone="info"><span className="font-semibold">Esta invitación fue revocada</span></InfoBand>
                        )}

                        {!info.isOwner && info.canAccept && info.overlap && (
                            <InfoBand tone="warning">Ya tenés otro turno a esa hora</InfoBand>
                        )}

                        {hasActions && (
                            <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
                                {info.canAccept && (
                                    <Button color="primary" isLoading={accept.isPending} isDisabled={busy} onPress={onAccept}>
                                        Aceptar
                                    </Button>
                                )}
                                {info.canDecline && (
                                    <Button variant="bordered" isLoading={decline.isPending} isDisabled={busy} onPress={onDecline}>
                                        Rechazar
                                    </Button>
                                )}
                                {info.canLeave && info.invitationId && (
                                    <Button variant="bordered" color="danger" isDisabled={busy} onPress={() => setConfirmLeave(true)}>
                                        Salir
                                    </Button>
                                )}
                            </div>
                        )}
                    </>
                )}
            </InvitationCard>

            <ConfirmModal
                isOpen={confirmLeave}
                onClose={() => setConfirmLeave(false)}
                onConfirm={onLeave}
                title="¿Querés salir de este turno?"
                message="Vas a liberar tu lugar. Para volver a sumarte, el organizador tiene que invitarte de nuevo."
                confirmLabel="Salir"
                isLoading={leave.isPending}
            />
        </Shell>
    );
}
