"use client";

import { serverNow } from "@/lib/clock";
import {
    Card,
    CardBody,
    Chip,
    Button,
    Spinner,
    Modal,
    ModalContent,
    ModalHeader,
    ModalBody,
    ModalFooter,
    Textarea,
    useDisclosure,
} from "@heroui/react";
import { useBookings, useCancelBooking, useRecurringBookings, useCancelRecurringBooking, usePriceChanges, type RecurringBooking } from "@/hooks/use-bookings";
import { formatClock } from "@/lib/datetime";
import { seriesCancelText, summarizeSeriesCancel } from "@/lib/recurring-cancel";
import { PayWithPointsButton } from "@/components/shared/pay-with-points-button";
import { cancelBookingText } from "@/lib/ajustes-textos";
import { PriceChangeNote } from "@/components/shared/price-change-note";
import { useAuthStore } from "@/stores/auth-store";
import { Navbar } from "@/components/layout/navbar";
import { MyClassesTab } from "@/components/classes/my-classes-tab";
import { AcademicCapIcon, ArrowPathRoundedSquareIcon, CalendarIcon, ClockIcon, CurrencyDollarIcon, MapPinIcon, UserPlusIcon, XMarkIcon } from "@heroicons/react/24/outline";
import { MyInvitationsTab } from "@/components/invitations/my-invitations-tab";
import { useInvitationsUnseen } from "@/hooks/use-invitations";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { getBookingStatusChip, isPayable } from "@/lib/booking-status";
import type { Booking, BookingStatus } from "@/types";

const DAYS_ES = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"];

/** "20:45" -> "8:45 pm" (formato único, lib/datetime) */
const formatTime12h = formatClock;

type BookingFilter = "UPCOMING" | "ALL" | "PENDING_PAYMENT" | "PAID" | BookingStatus;

const FILTER_TABS: { key: BookingFilter; label: string }[] = [
    { key: "UPCOMING", label: "Próximas reservas" },
    { key: "PENDING_PAYMENT", label: "Pendiente de pago" },
    { key: "PAID", label: "Pagadas" },
    { key: "COMPLETED", label: "Completadas" },
    { key: "CANCELLED", label: "Canceladas" },
    { key: "ALL", label: "Todas" },
];

/** Texto del estado vacío por filtro (redactado completo, sin armarlo con la etiqueta de la pestaña) */
const EMPTY_MESSAGES: Record<BookingFilter, string> = {
    UPCOMING: "No hay reservas próximas",
    PENDING_PAYMENT: "No hay reservas pendientes de pago",
    PAID: "No hay reservas pagadas",
    COMPLETED: "No hay reservas completadas",
    CANCELLED: "No hay reservas canceladas",
    ALL: "No tenés reservas",
    PENDING: "No hay reservas pendientes",
    CONFIRMED: "No hay reservas confirmadas",
};

export default function BookingsPage() {
    const { isAuthenticated, isHydrated } = useAuthStore();
    const router = useRouter();
    const [activeTab, setActiveTab] = useState<"bookings" | "recurring" | "classes" | "invitations">("bookings");
    const { data: invitationsUnseen } = useInvitationsUnseen();
    // ?tab=classes (al reservar una clase se vuelve acá) o ?tab=invitaciones
    useEffect(() => {
        const tab = new URLSearchParams(window.location.search).get("tab");
        if (tab === "classes") setActiveTab("classes");
        else if (tab === "invitaciones") setActiveTab("invitations");
    }, []);
    const [activeFilter, setActiveFilter] = useState<BookingFilter>("UPCOMING");

    const { data: recurringList, isLoading: recurringLoading } = useRecurringBookings();
    const cancelRecurring = useCancelRecurringBooking();
    const [seriesToCancel, setSeriesToCancel] = useState<RecurringBooking | null>(null);

    useEffect(() => {
        if (isHydrated && !isAuthenticated) {
            router.replace("/login");
        }
    }, [isHydrated, isAuthenticated, router]);

    const { data: bookingsResponse, isLoading } = useBookings();
    const bookings = Array.isArray(bookingsResponse?.data) ? bookingsResponse.data : [];
    const cancelBooking = useCancelBooking();
    const { data: priceChanges } = usePriceChanges();
    const { isOpen, onOpen, onClose } = useDisclosure();
    const [selectedBooking, setSelectedBooking] = useState<Booking | null>(null);
    const [cancelReason, setCancelReason] = useState("");

    if (!isHydrated) return <div className="flex min-h-screen items-center justify-center"><Spinner size="lg" /></div>;
    if (!isAuthenticated) return null;

    const nowMs = serverNow();
    const matchesFilter = (b: Booking, f: BookingFilter): boolean => {
        if (f === "ALL") return true;
        // Próximas: pagadas, no canceladas y cuyo turno aún no pasó (futuras pendientes de uso)
        if (f === "UPCOMING") {
            return b.status !== "CANCELLED"
                && b.paymentStatus === "PAID"
                && new Date(b.endDatetime).getTime() > nowMs;
        }
        // Pendiente de pago: solo lo que todavía se puede pagar (el turno no empezó)
        if (f === "PENDING_PAYMENT") return isPayable(b, nowMs);
        if (f === "PAID") return b.status === "CONFIRMED" && b.paymentStatus === "PAID";
        return b.status === f;
    };
    const filteredBookings = (bookings?.filter((b) => matchesFilter(b, activeFilter)) || []).sort((a, b) => {
        // En "Próximas" y "Pendiente de pago", la más cercana primero (la próxima a usar o a pagar);
        // en el resto, la más reciente primero
        const ta = new Date(a.startDatetime).getTime();
        const tb = new Date(b.startDatetime).getTime();
        return activeFilter === "UPCOMING" || activeFilter === "PENDING_PAYMENT" ? ta - tb : tb - ta;
    });

    const handleCancelClick = (booking: Booking) => {
        setSelectedBooking(booking);
        onOpen();
    };

    const handleConfirmCancel = () => {
        if (!selectedBooking) return;
        cancelBooking.mutate(
            { id: selectedBooking.id, reason: cancelReason },
            { onSuccess: () => { onClose(); setCancelReason(""); } }
        );
    };

    // Siempre en hora de Argentina (UTC-3), sin importar la zona del navegador
    const AR_TZ = "America/Argentina/Buenos_Aires";

    const formatDate = (dateStr: string) =>
        new Date(dateStr).toLocaleDateString("es-AR", {
            weekday: "long", year: "numeric", month: "long", day: "numeric", timeZone: AR_TZ,
        });

    const formatTime = (dateStr: string) =>
        new Date(dateStr).toLocaleTimeString("es-AR", {
            hour: "2-digit", minute: "2-digit", timeZone: AR_TZ,
        });

    return (
        <div className="flex min-h-screen flex-col">
            <Navbar />
            <main className="mx-auto w-full max-w-4xl flex-1 px-6 py-8">
                <h1 className="text-3xl font-bold">Mis Reservas</h1>
                <p className="mt-2 text-default-500">Gestioná todas tus reservas deportivas</p>

                {/* Main tabs: reservas vs turnos fijos */}
                <div className="mt-6 flex gap-2 border-b border-divider">
                    <button
                        onClick={() => setActiveTab("bookings")}
                        className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium transition-colors ${activeTab === "bookings"
                            ? "border-primary text-primary"
                            : "border-transparent text-default-500 hover:text-default-700"
                            }`}
                    >
                        Reservas
                    </button>
                    <button
                        onClick={() => setActiveTab("recurring")}
                        className={`-mb-px flex items-center gap-1.5 border-b-2 px-4 py-2 text-sm font-medium transition-colors ${activeTab === "recurring"
                            ? "border-primary text-primary"
                            : "border-transparent text-default-500 hover:text-default-700"
                            }`}
                    >
                        <ArrowPathRoundedSquareIcon className="h-4 w-4" />
                        Turnos fijos
                        {recurringList && recurringList.length > 0 && (
                            <span className="rounded-full bg-default-200 px-1.5 text-xs font-bold">
                                {recurringList.length}
                            </span>
                        )}
                    </button>
                    <button
                        onClick={() => setActiveTab("classes")}
                        className={`-mb-px flex items-center gap-1.5 border-b-2 px-4 py-2 text-sm font-medium transition-colors ${activeTab === "classes"
                            ? "border-primary text-primary"
                            : "border-transparent text-default-500 hover:text-default-700"
                            }`}
                    >
                        <AcademicCapIcon className="h-4 w-4" />
                        Clases
                    </button>
                    <button
                        onClick={() => setActiveTab("invitations")}
                        className={`-mb-px flex items-center gap-1.5 border-b-2 px-4 py-2 text-sm font-medium transition-colors ${activeTab === "invitations"
                            ? "border-primary text-primary"
                            : "border-transparent text-default-500 hover:text-default-700"
                            }`}
                    >
                        <UserPlusIcon className="h-4 w-4" />
                        Invitaciones
                        {invitationsUnseen === true && (
                            <span
                                className="h-2 w-2 rounded-full bg-primary"
                                role="img"
                                aria-label="Tenés invitaciones nuevas"
                            />
                        )}
                    </button>
                </div>

                {activeTab === "invitations" ? (
                    <MyInvitationsTab />
                ) : activeTab === "classes" ? (
                    <MyClassesTab />
                ) : activeTab === "recurring" ? (
                    <div className="mt-6 space-y-4">
                        {recurringLoading ? (
                            <div className="flex justify-center py-12"><Spinner size="lg" /></div>
                        ) : recurringList && recurringList.length > 0 ? (
                            recurringList.map((r) => (
                                <Card key={r.id} isPressable onPress={() => router.push(`/bookings/recurring/${r.id}`)} className="w-full">
                                    <CardBody className="flex-row items-center justify-between gap-4 p-4">
                                        <div className="flex-1">
                                            <div className="flex items-center gap-3">
                                                <h3 className="font-semibold">{r.facility.name}</h3>
                                                <Chip color={r.isActive ? "success" : "default"} size="sm" variant="flat">
                                                    {r.isActive ? "Activo" : "Finalizado"}
                                                </Chip>
                                            </div>
                                            <div className="mt-2 flex flex-wrap gap-4 text-sm text-default-500">
                                                <span className="flex items-center gap-1">
                                                    <ArrowPathRoundedSquareIcon className="h-3 w-3" />
                                                    Todos los {DAYS_ES[r.dayOfWeek]}
                                                </span>
                                                <span className="flex items-center gap-1">
                                                    <ClockIcon className="h-3 w-3" />
                                                    {formatTime12h(r.startTime)} — {formatTime12h(r.endTime)}
                                                </span>
                                                <span className="flex items-center gap-1">
                                                    <MapPinIcon className="h-3 w-3" />
                                                    {r.facility?.venue?.name ?? ""}
                                                </span>
                                            </div>
                                            <p className="mt-1 text-xs text-default-400">
                                                {r.upcomingCount} reserva{r.upcomingCount !== 1 ? "s" : ""} próxima{r.upcomingCount !== 1 ? "s" : ""} · {r.totalCount} en total ·
                                                hasta el {new Date(r.endDate).toLocaleDateString("es-AR", { day: "numeric", month: "long", year: "numeric" })}
                                            </p>
                                        </div>
                                        {r.isActive && r.upcomingCount > 0 && (
                                            <div onClick={(e) => e.stopPropagation()}>
                                                <Button
                                                    color="danger"
                                                    variant="light"
                                                    size="sm"
                                                    startContent={<XMarkIcon className="h-4 w-4" />}
                                                    onPress={() => setSeriesToCancel(r)}
                                                >
                                                    Cancelar todo
                                                </Button>
                                            </div>
                                        )}
                                    </CardBody>
                                </Card>
                            ))
                        ) : (
                            <div className="py-12 text-center">
                                <ArrowPathRoundedSquareIcon className="mx-auto h-12 w-12 text-default-300" />
                                <p className="mt-4 text-lg text-default-500">No tenés turnos fijos</p>
                                <Button color="primary" variant="flat" className="mt-4" as="a" href="/facilities">
                                    Explorar instalaciones
                                </Button>
                            </div>
                        )}
                    </div>
                ) : (
                    <>
              {/* Filter tabs */}
                            <div className="mt-6 flex flex-wrap gap-3 pt-2 pr-2">
                  {FILTER_TABS.map((tab) => {
                      const count = bookings?.filter((b) => matchesFilter(b, tab.key)).length || 0;
                      return (
                          <button
                              key={tab.key}
                              onClick={() => setActiveFilter(tab.key)}
                              className={`relative rounded-full px-4 py-1.5 text-sm font-medium transition-all ${activeFilter === tab.key
                                      ? "bg-primary text-white shadow-sm"
                                      : "bg-default-100 text-default-600 hover:bg-default-200"
                                  }`}
                          >
                              {tab.label}
                              {count > 0 && (
                                  <span className={`absolute -top-2 -right-2 flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[11px] font-bold leading-none shadow ${activeFilter === tab.key
                                      ? "bg-white !text-primary"
                                      : "bg-primary !text-white"
                                      }`}>
                                      {count}
                                  </span>
                              )}
                          </button>
                      );
                  })}
              </div>

              <div className="mt-6 space-y-4">
                  {isLoading ? (
                      <div className="flex justify-center py-12">
                          <Spinner size="lg" />
                      </div>
                  ) : filteredBookings.length > 0 ? (
                      filteredBookings.map((booking) => {
                          const chip = getBookingStatusChip(booking, nowMs);
                          const payable = isPayable(booking, nowMs);
                          return (
                              <Card key={booking.id} isPressable onPress={() => router.push(`/bookings/${booking.id}`)} className="w-full">
                                  <CardBody className="flex-row items-center justify-between gap-4 p-4">
                                      <div className="flex-1">
                                          <div className="flex flex-wrap items-center gap-2">
                                  <h3 className="font-semibold">{booking.facility.name}</h3>
                                              <Chip color={chip.color} size="sm" variant="flat">
                                                  {chip.label}
                                              </Chip>
                              </div>
                              <div className="mt-2 flex flex-wrap gap-4 text-sm text-default-500">
                                  <span className="flex items-center gap-1">
                                      <CalendarIcon className="h-3 w-3" />
                                      {formatDate(booking.startDatetime)}
                                  </span>
                                  <span className="flex items-center gap-1">
                                      <ClockIcon className="h-3 w-3" />
                                      {formatTime(booking.startDatetime)} — {formatTime(booking.endDatetime)}
                                  </span>
                                  <span className="flex items-center gap-1">
                                      <MapPinIcon className="h-3 w-3" />
                                                  {booking.facility?.venue?.name ?? ""}
                                  </span>
                              </div>
                              <p className="mt-1 text-sm font-medium text-success">
                                              Total: ${Math.round(Number(booking.totalPrice)).toLocaleString("en-US")} ARS
                              </p>
                                          {payable && (
                                              <PriceChangeNote change={priceChanges?.get(booking.id)} className="mt-1" />
                                          )}
                          </div>
                                      <div className="flex flex-col items-end gap-2">
                                          {payable && (
                                              <div onClick={(e) => e.stopPropagation()}>
                                                  <PayWithPointsButton bookingId={booking.id} total={Number(booking.totalPrice)} label="Pagar" />
                                              </div>
                                          )}
                                          <span className="text-xs text-primary whitespace-nowrap">Ver detalle →</span>
                                      </div>
                        </CardBody>
                    </Card>
                );
            })
                      ) : (
                          <div className="py-12 text-center">
                              <CalendarIcon className="mx-auto h-12 w-12 text-default-300" />
                              <p className="mt-4 text-lg text-default-500">
                                                        {EMPTY_MESSAGES[activeFilter]}
                                  </p>
                                  {activeFilter === "ALL" && (
                                      <Button color="primary" variant="flat" className="mt-4" as="a" href="/facilities">
                                          Explorar instalaciones
                                      </Button>
                                  )}
                      </div>
                  )}
              </div>
                    </>
                )}
            </main>

          <Modal isOpen={isOpen} onClose={onClose}>
              <ModalContent>
                  <ModalHeader>Cancelar Reserva</ModalHeader>
                  <ModalBody>
                        {selectedBooking && (
                            <p className="text-default-600">
                                {cancelBookingText({
                                    facilityName: selectedBooking.facility.name,
                                    startDatetime: selectedBooking.startDatetime,
                                    paid: selectedBooking.paymentStatus === "PAID",
                                    totalPrice: Number(selectedBooking.totalPrice),
                                })}
                            </p>
                        )}
                      <Textarea
                          label="Motivo (opcional)"
                            placeholder="¿Por qué cancelás?"
                          variant="bordered"
                          value={cancelReason}
                          onValueChange={setCancelReason}
                      />
                  </ModalBody>
                  <ModalFooter>
                      <Button variant="light" onPress={onClose}>Volver</Button>
                      <Button color="danger" onPress={handleConfirmCancel} isLoading={cancelBooking.isPending}>
                          Confirmar Cancelación
                      </Button>
                  </ModalFooter>
              </ModalContent>
          </Modal>

            {/* Modal: cancelar toda la serie de turno fijo */}
            <Modal isOpen={!!seriesToCancel} onClose={() => setSeriesToCancel(null)}>
                <ModalContent>
                    <ModalHeader>Cancelar turno fijo</ModalHeader>
                    <ModalBody>
                        <p className="text-default-600">
                            {seriesToCancel &&
                                seriesCancelText(summarizeSeriesCancel(seriesToCancel.bookings, serverNow(), true))}
                        </p>
                    </ModalBody>
                    <ModalFooter>
                        <Button variant="light" onPress={() => setSeriesToCancel(null)}>Volver</Button>
                        <Button
                            color="danger"
                            isLoading={cancelRecurring.isPending}
                            onPress={() => {
                                if (!seriesToCancel) return;
                                cancelRecurring.mutate(
                                    { id: seriesToCancel.id },
                                    { onSuccess: () => setSeriesToCancel(null) },
                                );
                            }}
                        >
                            Cancelar todo el turno fijo
                        </Button>
                    </ModalFooter>
                </ModalContent>
            </Modal>
      </div>
  );
}
