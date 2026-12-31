"use client";

import { use, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button, Card, CardBody, CardHeader, Chip, Spinner } from "@heroui/react";
import { CalendarIcon, ClockIcon, ExclamationTriangleIcon, MapPinIcon, UserIcon } from "@heroicons/react/24/outline";
import { Navbar } from "@/components/layout/navbar";
import { ConfirmModal } from "@/components/shared/confirm-modal";
import {
    useAcceptByToken,
    useDeclineByToken,
    useInvitationByToken,
    useLeaveInvitation,
} from "@/hooks/use-invitations";
import { formatDateAr, formatTimeAr } from "@/lib/datetime";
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
        <div className="flex min-h-screen flex-col bg-default-50">
            <Navbar />
            <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-6 sm:px-6">{children}</main>
        </div>
    );
}

function Unavailable() {
    return (
        <Shell>
            <p className="text-center text-default-500">{INVITATION_MESSAGES.linkUnavailable}</p>
        </Shell>
    );
}

function freeSpotsLabel(n: number | null): string {
    if (n === null) return "Sin límite de lugares";
    if (n <= 0) return "No quedan lugares";
    return `Quedan ${n} ${n === 1 ? "lugar" : "lugares"}`;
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

    if (!isHydrated) {
        return <div className="flex min-h-screen items-center justify-center"><Spinner size="lg" /></div>;
    }

    if (!isAuthenticated) {
        const next = `/invitacion/${token}`;
        return (
            <Shell>
                <Card className="shadow-none">
                    <CardHeader>
                        <h1 className="text-xl font-bold">Te invitaron a jugar</h1>
                    </CardHeader>
                    <CardBody className="gap-4 pt-0">
                        <p className="text-sm text-default-500">Iniciá sesión o registrate para ver la invitación.</p>
                        <div className="flex flex-col gap-2 sm:flex-row">
                            <Button as={Link} href={withNext("/login", next)} color="primary">Iniciar sesión</Button>
                            <Button as={Link} href={withNext("/register", next)} variant="bordered">Registrarme</Button>
                        </div>
                    </CardBody>
                </Card>
            </Shell>
        );
    }

    if (isLoading) {
        return <div className="flex min-h-screen items-center justify-center"><Spinner size="lg" /></div>;
    }

    if (error) {
        if ((error as Error & { code?: string }).code === "IV010") return <Unavailable />;
        return (
            <Shell>
                <p role="alert" className="text-center text-danger">{invitationErrorMessage(error)}</p>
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

    return (
        <Shell>
            <Card className="shadow-none">
                <CardHeader className="flex-col items-start gap-2">
                    <div className="flex w-full items-start justify-between gap-3">
                        <div>
                            <h1 className="text-xl font-bold">{info.facilityName}</h1>
                            <p className="mt-1 flex items-center gap-1 text-sm text-default-500">
                                <MapPinIcon className="h-3.5 w-3.5" aria-hidden="true" />
                                {info.venueName}
                            </p>
                        </div>
                        {chip && !info.isOwner && <Chip color={chip.color} variant="flat">{chip.label}</Chip>}
                    </div>
                    <div className="flex flex-wrap gap-3 text-sm text-default-500">
                        <span className="flex items-center gap-1 capitalize">
                            <CalendarIcon className="h-3.5 w-3.5" aria-hidden="true" /> {formatDateAr(info.startDatetime)}
                        </span>
                        <span className="flex items-center gap-1">
                            <ClockIcon className="h-3.5 w-3.5" aria-hidden="true" /> {formatTimeAr(info.startDatetime)} — {formatTimeAr(info.endDatetime)}
                        </span>
                        {info.organizerName && (
                            <span className="flex items-center gap-1">
                                <UserIcon className="h-3.5 w-3.5" aria-hidden="true" /> Organiza {info.organizerName}
                            </span>
                        )}
                    </div>
                    <p className="text-sm text-default-500">{freeSpotsLabel(info.freeSpots)}</p>
                </CardHeader>

                <CardBody className="gap-4 pt-0">
                    {info.isOwner && <p className="text-sm font-semibold">{INVITATION_MESSAGES.ownBooking}</p>}

                    {!info.isOwner && left && (
                        <div>
                            <p className="text-sm font-semibold">Saliste de este turno</p>
                            <p className="text-sm text-default-500">{INVITATION_MESSAGES.askAgain}</p>
                        </div>
                    )}

                    {!info.isOwner && revoked && (
                        <p className="text-sm font-semibold">Esta invitación fue revocada</p>
                    )}

                    {!info.isOwner && info.canAccept && info.overlap && (
                        <div role="alert" className="flex items-center gap-2 rounded-lg border border-warning/40 p-3 text-sm">
                            <ExclamationTriangleIcon className="h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
                            Ya tenés otro turno a esa hora
                        </div>
                    )}

                    {!info.isOwner && (info.canAccept || info.canDecline || info.canLeave) && (
                        <div className="flex flex-col gap-2 sm:flex-row">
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
                </CardBody>
            </Card>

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
