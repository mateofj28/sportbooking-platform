"use client";

import { serverNow, serverDate } from "@/lib/clock";
import { use, useState } from "react";
import { Button, Card, CardBody, Chip, Divider, Spinner } from "@heroui/react";
import { useRouter } from "next/navigation";
import { useBooking, useCancelBooking, usePriceChanges } from "@/hooks/use-bookings";
import { PayWithPointsButton } from "@/components/shared/pay-with-points-button";
import { cancelBookingText } from "@/lib/ajustes-textos";
import { PriceChangeNote } from "@/components/shared/price-change-note";
import { getBookingStatusChip, isPayable } from "@/lib/booking-status";
import { formatTimeAr, formatDateAr } from "@/lib/datetime";
import { ConfirmModal } from "@/components/shared/confirm-modal";
import { Navbar } from "@/components/layout/navbar";
import { MediaImage } from "@/components/shared/media-image";
import { InvitationsSection } from "@/components/invitations/invitations-section";
import { useAuthStore } from "@/stores/auth-store";
import { ArrowLeftIcon, ArrowPathRoundedSquareIcon, CalendarIcon, CheckIcon, ClockIcon, ExclamationTriangleIcon, MapPinIcon, ShieldCheckIcon, UserIcon, XMarkIcon } from "@heroicons/react/24/outline";

function formatDateLong(dateStr: string): string {
    return formatDateAr(dateStr);
}
const formatTime = formatTimeAr;
function formatPrice(v: number): string {
    return Math.round(Number(v)).toLocaleString("en-US");
}
function durationMin(start: string, end: string): number {
    return Math.round((new Date(end).getTime() - new Date(start).getTime()) / 60000);
}

export default function BookingDetailPage({ params }: { params: Promise<{ id: string }> }) {
    const { id } = use(params);
    const router = useRouter();
    const { data: booking, isLoading } = useBooking(id);
    const { data: priceChanges } = usePriceChanges();
    const cancelBooking = useCancelBooking();
    const [confirmCancel, setConfirmCancel] = useState(false);
    const authUserId = useAuthStore((s) => s.user?.id);

    if (isLoading) {
        return <div className="flex min-h-screen items-center justify-center"><Spinner size="lg" /></div>;
    }
    if (!booking) {
        return (
            <div className="flex min-h-screen flex-col">
                <Navbar />
                <main className="mx-auto w-full max-w-2xl flex-1 px-6 py-8">
                    <p className="text-center text-default-500">Reserva no encontrada</p>
                </main>
            </div>
        );
    }

    const chip = getBookingStatusChip(booking);
    const isRecurring = !!booking.recurringBookingId;
    const isPast = new Date(booking.startDatetime) < serverDate();
    const canPay = isPayable(booking);
    // El cliente solo puede cancelar hasta 24 horas antes del inicio del turno
    const CANCEL_LIMIT_MS = 24 * 60 * 60 * 1000;
    const msToStart = new Date(booking.startDatetime).getTime() - serverNow();
    const withinCancelWindow = msToStart >= CANCEL_LIMIT_MS;
    const canCancel = booking.status === "CONFIRMED" && !isPast && withinCancelWindow;
    // Mostrar aviso cuando ya no se puede cancelar por el límite (reserva aún futura y activa)
    const cancelBlockedByTime = booking.status === "CONFIRMED" && !isPast && !withinCancelWindow;
    const showInvitations =
        !isRecurring &&
        !!authUserId &&
        booking.userId === authUserId &&
        booking.status === "CONFIRMED" &&
        new Date(booking.startDatetime).getTime() > serverNow();
    const mins = durationMin(booking.startDatetime, booking.endDatetime);

    return (
        <div className="flex min-h-screen flex-col bg-default-50">
            <Navbar />
            <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:px-6">
                <Button variant="light" size="sm" startContent={<ArrowLeftIcon className="h-4 w-4" />} onPress={() => router.back()} className="mb-4">
                    Volver
                </Button>

                {/* Hero */}
                <div className="relative overflow-hidden rounded-2xl">
                    <MediaImage src={booking.facility.imageUrl} alt={booking.facility.name} className="h-48 w-full sm:h-60" />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />
                    <div className="absolute bottom-0 left-0 right-0 flex items-end justify-between gap-3 p-5">
                        <div>
                            {booking.facility.sport?.name && (
                                <Chip size="sm" variant="flat" className="mb-2 bg-white/20 text-white backdrop-blur">
                                    {booking.facility.sport.name}
                                </Chip>
                            )}
                            <h1 className="text-2xl font-bold text-white">{booking.facility.name}</h1>
                            <p className="mt-1 flex items-center gap-1 text-sm text-white/80">
                                <MapPinIcon className="h-3.5 w-3.5" />
                                {booking.facility.venue?.name}{booking.facility.venue?.city ? ` — ${booking.facility.venue.city}` : ""}
                            </p>
                        </div>
                        <Chip color={chip.color} variant="solid" className="shadow-md">{chip.label}</Chip>
                    </div>
                </div>

                {/* Contenido en dos columnas */}
                <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_340px]">
                    {/* Detalles */}
                    <div className="space-y-4">
                        {isRecurring && (
                            <div className="flex items-center gap-2 rounded-xl border border-secondary/30 bg-secondary/10 px-4 py-3 text-sm text-secondary-700">
                                <ArrowPathRoundedSquareIcon className="h-4 w-4" />
                                Esta reserva es parte de un <strong>turno fijo semanal</strong>.
                            </div>
                        )}

                        {isRecurring && booking.paymentStatus !== "PAID" && booking.status === "CONFIRMED" && !isPast && (
                            <div className="flex items-start gap-2 rounded-xl border border-warning/40 bg-warning/10 px-4 py-3 text-sm text-warning-700">
                                <ExclamationTriangleIcon className="mt-0.5 h-4 w-4 flex-shrink-0" />
                                <span>
                                    El pago debe realizarse <strong>al menos 24 horas antes</strong> de la fecha
                                    (antes del <strong>{formatDateLong(new Date(new Date(booking.startDatetime).getTime() - 24 * 60 * 60 * 1000).toISOString())}</strong>).
                                    De lo contrario, la reserva se cancelará automáticamente y el horario quedará disponible.
                                </span>
                            </div>
                        )}

                        <Card className="border border-divider shadow-none">
                            <CardBody className="gap-0 p-0">
                                <DetailRow icon={<CalendarIcon className="h-4 w-4" />} label="Fecha" value={<span className="capitalize">{formatDateLong(booking.startDatetime)}</span>} />
                                <Divider />
                                <DetailRow icon={<ClockIcon className="h-4 w-4" />} label="Horario" value={`${formatTime(booking.startDatetime)} — ${formatTime(booking.endDatetime)} · ${mins} min`} />
                                <Divider />
                                <DetailRow icon={<UserIcon className="h-4 w-4" />} label="Cliente" value={booking.user ? `${booking.user.firstName} ${booking.user.lastName}` : "Cliente"} />
                            </CardBody>
                        </Card>

                        {booking.notes && (
                            <Card className="border border-divider shadow-none">
                                <CardBody>
                                    <p className="text-xs font-medium text-default-400">Notas</p>
                                    <p className="mt-1 text-sm text-default-700">{booking.notes}</p>
                                </CardBody>
                            </Card>
                        )}

                        {booking.status === "CANCELLED" && booking.cancellationReason && (
                            <Card className="border border-danger/30 bg-danger/5 shadow-none">
                                <CardBody>
                                    <p className="text-xs font-medium text-danger">Motivo de cancelación</p>
                                    <p className="mt-1 text-sm text-default-700">{booking.cancellationReason}</p>
                                </CardBody>
                            </Card>
                        )}

                        {showInvitations && (
                            <InvitationsSection
                                bookingId={booking.id}
                                facilityName={booking.facility.name}
                                startDatetime={booking.startDatetime}
                            />
                        )}
                    </div>

                    {/* Resumen de pago (sticky) */}
                    <div className="lg:sticky lg:top-6 lg:self-start">
                        <Card className="border border-divider shadow-sm">
                            <CardBody className="gap-4">
                                <div>
                                    <p className="text-xs font-medium text-default-400">Estado del pago</p>
                                    <div className="mt-1 flex items-center gap-2">
                                        <Chip color={booking.paymentStatus === "PAID" ? "success" : "warning"} variant="flat" size="sm">
                                            {booking.paymentStatus === "PAID" ? "Pagado" : "Pendiente de pago"}
                                        </Chip>
                                    </div>
                                </div>

                                <Divider />

                                <div className="flex items-center justify-between">
                                    <span className="text-sm text-default-500">Total</span>
                                    <span className="text-2xl font-bold">${formatPrice(booking.totalPrice)}</span>
                                </div>
                                <p className="-mt-2 text-xs text-default-400">{booking.currency} · comisión de servicio incluida</p>
                                {canPay && <PriceChangeNote change={priceChanges?.get(booking.id)} />}

                                {(canPay || canCancel || cancelBlockedByTime) && <Divider />}

                                {canPay && (
                                    <PayWithPointsButton bookingId={booking.id} total={Number(booking.totalPrice)} size="lg" fullWidth />
                                )}

                                {booking.paymentStatus === "PAID" && booking.status === "CONFIRMED" && (
                                    <div className="flex items-center justify-center gap-2 rounded-lg bg-success/10 py-2 text-sm text-success">
                                        <ShieldCheckIcon className="h-4 w-4" /> Pagada con tus créditos
                                    </div>
                                )}

                                {canCancel && (
                                    <Button
                                        color="danger"
                                        variant="light"
                                        startContent={<XMarkIcon className="h-4 w-4" />}
                                        onPress={() => setConfirmCancel(true)}
                                    >
                                        Cancelar reserva
                                    </Button>
                                )}

                                {cancelBlockedByTime && (
                                    <div className="flex items-start gap-2 rounded-lg bg-default-100 p-3 text-xs text-default-500">
                                        <ExclamationTriangleIcon className="mt-0.5 h-4 w-4 flex-shrink-0 text-warning" />
                                        <span>
                                            Ya no es posible cancelar: solo se puede cancelar hasta
                                            <strong> 24 horas antes</strong> del inicio del turno.
                                        </span>
                                    </div>
                                )}
                            </CardBody>
                        </Card>
                    </div>
                </div>
            </main>

            <ConfirmModal
                isOpen={confirmCancel}
                onClose={() => setConfirmCancel(false)}
                onConfirm={() => cancelBooking.mutate(
                    { id: booking.id },
                    { onSuccess: () => { setConfirmCancel(false); router.push("/bookings"); } },
                )}
                title="Cancelar reserva"
                message={cancelBookingText({
                    facilityName: booking.facility.name,
                    startDatetime: booking.startDatetime,
                    paid: booking.paymentStatus === "PAID",
                    totalPrice: Number(booking.totalPrice),
                })}
                confirmLabel="Sí, cancelar reserva"
                isLoading={cancelBooking.isPending}
            />
        </div>
    );
}

function DetailRow({ icon, label, value }: { icon: React.ReactNode; label: string; value: React.ReactNode }) {
    return (
        <div className="flex items-center gap-3 px-4 py-3.5">
            <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg bg-default-100 text-default-500">{icon}</span>
            <div className="min-w-0">
                <p className="text-xs text-default-400">{label}</p>
                <p className="text-sm font-medium text-default-800">{value}</p>
            </div>
        </div>
    );
}
