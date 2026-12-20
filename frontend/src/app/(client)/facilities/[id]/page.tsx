"use client";

import { serverNow, serverDate, arTodayLocalDate, isArToday } from "@/lib/clock";
import { use, useState, useMemo, useEffect } from "react";
import { formatClock } from "@/lib/datetime";
import {
    Button,
    Card,
    CardBody,
    CardHeader,
    Chip,
    Divider,
    Textarea,
    Spinner,
    Modal,
    ModalContent,
    ModalHeader,
    ModalBody,
    ModalFooter,
    useDisclosure,
} from "@heroui/react";
import { useFacility, useFacilities } from "@/hooks/use-facilities";
import { useCreateBooking, useCreateRecurringBooking, type RecurringPayMode } from "@/hooks/use-bookings";
import { durationOptionsForSport } from "@/components/shared/availability-picker";
import { finalPricePerTurn } from "@/lib/pricing";
import { formatPoints } from "@/lib/points";
import { useMyBalance } from "@/hooks/use-wallet";
import { InsufficientBalance } from "@/components/shared/insufficient-balance";
import { RecurringPayModal } from "@/components/shared/recurring-pay-modal";
import Link from "next/link";
import { useFacilityAvailability, useAvailabilitySummary } from "@/hooks/use-availability";
import { useAvailabilityRealtime } from "@/hooks/use-availability-realtime";
import { useToastStore } from "@/stores/toast-store";
import type { Facility } from "@/types";
import { useAuthStore } from "@/stores/auth-store";
import { Navbar } from "@/components/layout/navbar";
import { CheckIcon, ChevronLeftIcon, ChevronRightIcon, ClockIcon, CurrencyDollarIcon, ExclamationTriangleIcon, MapPinIcon, UsersIcon } from "@heroicons/react/24/outline";
import { useRouter } from "next/navigation";

const DAYS_ES = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
const MONTHS_ES = [
    "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
    "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];

/** Minutos desde medianoche en hora local de Argentina (UTC-3), sin depender de la zona del navegador */
function argentinaNowMinutes(): number {
    const now = serverDate();
    // Hora UTC + offset de Argentina (-3h)
    const arMs = now.getTime() + now.getTimezoneOffset() * 60000 - 3 * 60 * 60000;
    const ar = new Date(arMs);
    return ar.getHours() * 60 + ar.getMinutes();
}

function generateTimeSlots(openTime: string, closeTime: string, durationMin: number, isToday: boolean) {
    const slots: string[] = [];
    const [openH, openM] = openTime.split(":").map(Number);
    const [closeH, closeM] = closeTime.split(":").map(Number);
    const startMinutes = openH * 60 + openM;
    let endMinutes = closeH * 60 + closeM;
    // Si cruza medianoche (cierre <= apertura), extender el fin 24h
    if (endMinutes <= startMinutes) endMinutes += 24 * 60;

    // Si es hoy, solo mostrar slots que empiecen después de la hora actual (hora AR)
    let minStart = startMinutes;
    if (isToday) {
        const nowMinutes = argentinaNowMinutes();
        // Redondear hacia arriba al siguiente slot
        minStart = Math.max(startMinutes, Math.ceil(nowMinutes / durationMin) * durationMin);
    }

    for (let m = minStart; m + durationMin <= endMinutes; m += durationMin) {
        const mInDay = m % (24 * 60);
        const h = Math.floor(mInDay / 60);
        const min = mInDay % 60;
        slots.push(`${h.toString().padStart(2, "0")}:${min.toString().padStart(2, "0")}`);
    }
    return slots;
}

/** "20:45" -> "8:45 pm" (formato único, lib/datetime) */
const formatTime12h = formatClock;

/** Formatea un precio con separador de miles con coma: 25000 -> "25,000" */
function formatPrice(value: number): string {
    return Math.round(value).toLocaleString("en-US");
}

/**
 * Fecha "YYYY-MM-DD" usando los componentes LOCALES del Date (no UTC).
 * Evita el desfase de día que produce toISOString() cuando la hora local y UTC
 * caen en días distintos (p. ej. de noche en Argentina, UTC ya es el día siguiente).
 */
function toLocalDateStr(d: Date): string {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
}

function getRemainingDaysOfMonth(): Date[] {
    const days: Date[] = [];
    const today = arTodayLocalDate();
    const lastDay = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();
    const remaining = lastDay - today.getDate();
    // Show at least 30 days ahead (current month + next month if needed)
    const totalDays = Math.max(remaining + 1, 30);
    for (let i = 0; i < totalDays; i++) {
        const d = new Date(today);
        d.setDate(today.getDate() + i);
        days.push(d);
    }
    return days;
}

export default function FacilityDetailPage({
    params,
}: {
    params: Promise<{ id: string }>;
}) {
    const { id } = use(params);
    const router = useRouter();
    const { isAuthenticated } = useAuthStore();
    const { data: facility, isLoading } = useFacility(id);
    const addToast = useToastStore((s) => s.addToast);
    const createBooking = useCreateBooking();
    const createRecurring = useCreateRecurringBooking();

    const [selectedDate, setSelectedDate] = useState<Date>(() => arTodayLocalDate());
    const [selectedSlot, setSelectedSlot] = useState<string | null>(null);
    const [duration, setDuration] = useState<number>(60);
    const [notes, setNotes] = useState("");
    const [step, setStep] = useState<"select" | "confirm">("select");

    // Modo de reserva: única o turno fijo (semanal)
    const [mode, setMode] = useState<"single" | "recurring">("single");
    const [recurringResult, setRecurringResult] = useState<null | {
        createdCount: number;
        skippedCount: number;
        skipped: { date: string; reason: string }[];
        paidCount: number;
        paidTotal: number;
    }>(null);
    // Modal "¿Cómo querés pagar el turno fijo?"
    const [payChoiceOpen, setPayChoiceOpen] = useState(false);

    // Modal de advertencia al reservar para HOY (no se podrá cancelar).
    // "pendingAction" indica qué confirmar al aceptar: reserva única o turno fijo.
    const { isOpen: isTodayWarnOpen, onOpen: onTodayWarnOpen, onClose: onTodayWarnClose } = useDisclosure();
    const [pendingAction, setPendingAction] = useState<"single" | "recurring">("single");

    const days = useMemo(() => getRemainingDaysOfMonth(), []);

    // Get schedule for selected day
    const dayOfWeek = useMemo(() => (selectedDate.getDay() + 6) % 7, [selectedDate]);
    const schedule = facility?.schedules?.find((s) => s.dayOfWeek === dayOfWeek && s.isActive);

    // Disponibilidad del día seleccionado — una sola RPC, caché de 1 min.
    // Antes: useQueries con N queries paralelas (una por cada día del mes via apiClient
    // apuntando al backend NestJS que ya no existe). Ahora: una query on-demand
    // por el día visible, usando supabase.rpc directamente.
    const dateStr = toLocalDateStr(selectedDate);
    const { data: availability, isLoading: loadingAvailability } = useFacilityAvailability(
        id,
        dateStr,
        !!facility,
    );

    // Refresca la disponibilidad solo cuando la base avisa un cambio en esta cancha
    // (reserva, cancelación, bloqueo, horario o tarifa). Sin polling.
    useAvailabilityRealtime(facility ? id : undefined);

    // Saldo de créditos: la reserva única se paga al confirmarla (billetera, migración 043)
    const { data: balance = 0, isLoading: balanceLoading } = useMyBalance();

    // Un error de confirmación se refiere al turno que se intentó reservar. Si el usuario
    // cambia de turno, día, duración o modo, ese mensaje ya no aplica: se limpia.
    const resetBooking = createBooking.reset;
    const resetRecurring = createRecurring.reset;
    // OJO: nunca durante el envío. Un reset() desprende la mutación en curso y los onSuccess pasados a mutate()
    // no se ejecutan: el turno se creaba (y se cobraba) pero la pantalla no se enteraba.
    const submitting = createBooking.isPending || createRecurring.isPending;
    useEffect(() => {
        if (submitting) return;
        resetBooking();
        resetRecurring();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [selectedSlot, selectedDate, duration, mode, resetBooking, resetRecurring]);

    /** ¿El día tiene al menos un slot disponible? Se evalúa localmente
     *  a partir del horario del día (sin fetch adicional por cada día del calendario). */
    const dayHasAvailableSlots = (day: Date): boolean => {
        const dow = (day.getDay() + 6) % 7;
        const daySchedule = facility?.schedules?.find((s) => s.dayOfWeek === dow && s.isActive);
        if (!daySchedule || !facility) return false;
        // Si es el día seleccionado y ya tenemos la respuesta del backend, usarla
        if (toLocalDateStr(day) === dateStr && availability) {
            return availability.slots.some((s) => s.available);
        }
        // Para los demás días: estimación local a partir del horario (no fetch por cada día)
        const isDayToday = isArToday(day);
        return generateTimeSlots(daySchedule.openTime, daySchedule.closeTime, facility.minBookingDuration, isDayToday).length > 0;
    };

    const isToday = isArToday(selectedDate);
    const timeSlots = useMemo(() => {
        if (availability?.slots) {
            return availability.slots;
        }
        if (!schedule || !facility) return [];
        const nowMin = argentinaNowMinutes();
        return generateTimeSlots(schedule.openTime, schedule.closeTime, facility.minBookingDuration, false)
            .map((t) => {
                if (!isToday) return { time: t, available: true };
                const [h, m] = t.split(":").map(Number);
                const slotMin = h * 60 + m;
                return { time: t, available: slotMin > nowMin };
            });
    }, [availability, schedule, facility, isToday]);

    // Si llega un aviso en tiempo real y el turno elegido ya no está libre
    // (otro usuario lo reservó), quitar la selección para no confirmar un turno tomado.
    useEffect(() => {
        if (!selectedSlot) return;
        // Mientras se crea la reserva (o justo después) el turno propio aparece ocupado: no es un aviso ni se limpia
        if (submitting || createBooking.isSuccess || createRecurring.isSuccess || recurringResult) return;
        const current = timeSlots.find((s) => (typeof s === "string" ? s : s.time) === selectedSlot);
        const stillAvailable = !!current && (typeof current === "string" || current.available);
        if (!stillAvailable) {
            // Avisar solo si el turno sigue en la grilla pero quedó ocupado/bloqueado
            // (ej. otra persona lo acaba de reservar). Si no existe en este día, limpiar en silencio.
            // `reason` solo viene en los slots de la RPC (la estimación local no la tiene)
            const reason = current && typeof current !== "string" && "reason" in current ? current.reason : undefined;
            const taken = reason === "booked" || reason === "blocked";
            if (taken) addToast(`El turno de las ${formatTime12h(selectedSlot)} ya no está disponible. Elegí otro horario.`);
            setSelectedSlot(null);
            setStep("select");
        }
    }, [timeSlots, selectedSlot, submitting, createBooking.isSuccess, createRecurring.isSuccess, recurringResult]);

    // Duration options (según deporte: fútbol solo 60 min)
    const durationOptions = useMemo(() => {
        if (!facility) return [];
        return durationOptionsForSport(facility.sport?.name, facility.minBookingDuration, facility.maxBookingDuration);
    }, [facility]);

    // Asegurar que la duración seleccionada sea válida para las opciones disponibles
    useEffect(() => {
        if (durationOptions.length && !durationOptions.includes(duration)) {
            setDuration(durationOptions[0]);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [durationOptions]);

    // Calculate end time
    const endTime = useMemo(() => {
        if (!selectedSlot) return "";
        const [h, m] = selectedSlot.split(":").map(Number);
        const totalMin = h * 60 + m + duration;
        const endH = Math.floor(totalMin / 60);
        const endM = totalMin % 60;
        return `${endH.toString().padStart(2, "0")}:${endM.toString().padStart(2, "0")}`;
    }, [selectedSlot, duration]);

    // Calculate price (maneja tarifas que cruzan medianoche + comisión de servicio)
    const price = useMemo(() => {
        if (!facility?.pricing || !selectedSlot) return 0;
        const toMin = (t: string) => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };
        const slotMin = toMin(selectedSlot);
        const pricing = facility.pricing.find((p) => {
            if (!p.isActive) return false;
            const matchDay = p.dayOfWeek === null || p.dayOfWeek === undefined || p.dayOfWeek === dayOfWeek;
            if (!matchDay) return false;
            const start = toMin(p.startTime);
            const end = toMin(p.endTime);
            if (end <= start) return slotMin >= start || slotMin < end; // cruza medianoche
            return slotMin >= start && slotMin < end;
        });
        if (!pricing) return 0;
        // La tarifa es el precio del turno (fijo, sin importar la duración)
        return finalPricePerTurn(pricing);
    }, [facility, selectedSlot, dayOfWeek]);

    /**
     * Construye el instante UTC real (ISO) para una hora "HH:mm" del día
     * seleccionado, interpretada como HORA LOCAL DE ARGENTINA (UTC-3).
     * Si el slot es de madrugada (hora < apertura y el horario cruza medianoche),
     * corresponde al DÍA SIGUIENTE (la jornada arranca la noche anterior).
     */
    const buildArIso = (baseDate: Date, time: string): string => {
        const [h, m] = time.split(":").map(Number);
        const openH = schedule ? Number(schedule.openTime.split(":")[0]) : 0;
        const openM = schedule ? Number(schedule.openTime.split(":")[1]) : 0;
        const closeH = schedule ? Number(schedule.closeTime.split(":")[0]) : 0;
        const closeM = schedule ? Number(schedule.closeTime.split(":")[1]) : 0;
        const crossesMidnight = (closeH * 60 + closeM) <= (openH * 60 + openM);
        const isEarlyMorning = crossesMidnight && (h * 60 + m) < (openH * 60 + openM);
        // Fecha base en componentes (año/mes/día) del día elegido
        const y = baseDate.getFullYear();
        const mo = baseDate.getMonth();
        const d = baseDate.getDate() + (isEarlyMorning ? 1 : 0);
        // Hora local AR -> UTC: sumar 3h de offset
        return new Date(Date.UTC(y, mo, d, h + 3, m, 0)).toISOString();
    };

    // Ventana de cancelación: el cliente solo puede cancelar con 24h o más de
    // anticipación al INICIO del turno (igual que el backend). Si el turno elegido
    // empieza dentro de las próximas 24h, ya no se podrá cancelar -> mostrar aviso.
    const CANCEL_WINDOW_MS = 24 * 60 * 60 * 1000;
    const startsWithinCancelWindow = useMemo(() => {
        if (!selectedSlot) return false;
        const startMs = new Date(buildArIso(selectedDate, selectedSlot)).getTime();
        return startMs - serverNow() < CANCEL_WINDOW_MS;
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [selectedSlot, selectedDate, schedule]);

    /** Crea la reserva (pago/confirmación real). */
    const confirmBooking = () => {
        if (!selectedSlot) return;

        const startDatetime = buildArIso(selectedDate, selectedSlot);
        const endDatetime = buildArIso(selectedDate, endTime);

        createBooking.mutate(
            { facilityId: id, startDatetime, endDatetime, notes: notes || undefined },
            { onSuccess: () => router.push("/bookings") }
        );
    };

    /**
     * Click en "Confirmar Reserva".
     * Si la reserva es para HOY, primero muestra un aviso de que no podrá cancelarse
     * (la cancelación requiere 24h de anticipación). Si no es hoy, confirma directo.
     */
    const handleBooking = () => {
        if (!isAuthenticated) {
            router.push("/login");
            return;
        }
        if (!selectedSlot) return;

        if (startsWithinCancelWindow) {
            setPendingAction("single");
            onTodayWarnOpen();
            return;
        }
        confirmBooking();
    };

    /** Aceptar en el modal de hoy: cierra y procede con la acción pendiente. */
    const handleConfirmToday = () => {
        onTodayWarnClose();
        // El turno fijo ya no pasa por acá: su aviso de 24 h está en el modal de pago
        confirmBooking();
    };

    /**
     * Día calendario REAL (hora AR, como Date en UTC) en que empieza el turno. Un slot de
     * madrugada (ej. 1:00 am en la grilla del jueves) es del día siguiente, igual que en la
     * reserva única (buildArIso). Antes se usaba el día de la grilla y la serie quedaba un día antes.
     */
    const recurringFirstDayAr = (slot: string): Date =>
        new Date(new Date(buildArIso(selectedDate, slot)).getTime() - 3 * 60 * 60 * 1000);

    /** Crea el turno fijo con la forma de pago elegida (todo, la próxima o nada). */
    const confirmRecurringBooking = (payMode: RecurringPayMode) => {
        if (!selectedSlot) return;

        const firstStartAr = recurringFirstDayAr(selectedSlot);
        const startDate = firstStartAr.toISOString().slice(0, 10);
        const dow = (firstStartAr.getUTCDay() + 6) % 7; // 0=Lunes..6=Domingo

        // Hora de fin de reloj: "24:00" -> "00:00", "25:00" -> "01:00"
        const [endH, endM] = endTime.split(":").map(Number);
        const endClock = `${String(endH % 24).padStart(2, "0")}:${String(endM).padStart(2, "0")}`;

        createRecurring.mutate(
            {
                facilityId: id,
                dayOfWeek: dow,
                startTime: selectedSlot,
                endTime: endClock,
                startDate,
                notes: notes || undefined,
                payMode,
            },
            {
                onSuccess: (res) => {
                    setPayChoiceOpen(false);
                    setRecurringResult({
                        createdCount: res.createdCount,
                        skippedCount: res.skippedCount,
                        skipped: res.skipped,
                        paidCount: res.paidCount ?? 0,
                        paidTotal: res.paidTotal ?? 0,
                    });
                },
            }
        );
    };

    /**
     * Click en "Crear turno fijo".
     * Si la PRIMERA fecha del turno fijo es HOY, avisa que esa reserva no podrá
     * cancelarse antes de confirmar. Si no, crea directo.
     */
    const handleRecurringBooking = () => {
        if (!isAuthenticated) {
            router.push("/login");
            return;
        }
        if (!selectedSlot) return;

        // Pregunta cómo pagar (y avisa si la primera fecha es en menos de 24 h)
        createRecurring.reset();
        setPayChoiceOpen(true);
    };

    if (isLoading) {
        return (
            <div className="flex min-h-screen items-center justify-center">
                <Spinner size="lg" />
            </div>
        );
    }

    if (!facility) {
        return (
            <div className="flex min-h-screen items-center justify-center">
                <p>Instalación no encontrada</p>
            </div>
        );
    }

    const isMonthly = facility.sport?.billingType === "MONTHLY";

    return (
        <div className="flex min-h-screen flex-col">
            <Navbar />
            <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6">
                <Button variant="light" size="sm" startContent={<ChevronLeftIcon className="h-4 w-4" />} onPress={() => router.back()} className="mb-4">
                    Volver
                </Button>
                {/* Header */}
                <div className="mb-6">
                    <div className="flex items-start justify-between">
                        <div>
                            <h1 className="text-2xl font-bold">{facility.name}</h1>
                            <p className="mt-1 flex items-center gap-1 text-sm text-default-500">
                                <MapPinIcon className="h-3.5 w-3.5" />
                                {facility.venue?.name ?? ""} — {facility.venue?.address ?? ""}, {facility.venue?.city ?? ""}
                            </p>
                        </div>
                        <Chip color="primary" variant="flat" size="lg">
                            {facility.sport?.name ?? ""}
                        </Chip>
                    </div>
                    {facility.description && (
                        <p className="mt-3 text-sm text-default-600">{facility.description}</p>
                    )}
                    <div className="mt-3 flex flex-wrap gap-2">
                        {facility.surfaceType && <Chip size="sm" variant="flat" className="px-2.5 gap-1">{facility.surfaceType}</Chip>}
                        {facility.isIndoor && <Chip size="sm" variant="flat" className="px-2.5 gap-1" color="secondary">Indoor</Chip>}
                        {facility.capacity && (
                            <Chip size="sm" variant="flat" className="px-2.5 gap-1" startContent={<UsersIcon className="h-3 w-3" />}>
                                {facility.capacity} jugadores
                            </Chip>
                        )}
                        <Chip size="sm" variant="flat" className="px-2.5 gap-1" startContent={<ClockIcon className="h-3 w-3" />}>
                            {facility.minBookingDuration === facility.maxBookingDuration ? facility.minBookingDuration : `${facility.minBookingDuration}–${facility.maxBookingDuration}`} min
                        </Chip>
                    </div>
                </div>

                {/* Deportes por mensualidad: no se reserva por turno */}
                {isMonthly ? (
                    <Card className="shadow-sm">
                        <CardBody className="items-center gap-3 py-10 text-center">
                            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-secondary/10">
                                <UsersIcon className="h-6 w-6 text-secondary" />
                            </div>
                            <h2 className="text-lg font-bold">Este deporte se abona por mensualidad</h2>
                            <p className="max-w-md text-sm text-default-500">
                                {facility.sport?.name ?? ""} no se reserva por turno individual. Para sumarte,
                                consultá en el complejo por la inscripción mensual y los horarios de las clases.
                            </p>
                            <div className="mt-2 flex flex-wrap items-center justify-center gap-2 text-sm text-default-600">
                                <MapPinIcon className="h-4 w-4" />
                                <span>{facility.venue?.name ?? ""} — {facility.venue?.address ?? ""}, {facility.venue?.city ?? ""}</span>
                            </div>
                        </CardBody>
                    </Card>
                ) : (
                    <>
                {/* Booking Flow */}
                <Card className="shadow-sm">
                    <CardHeader className="flex-col items-start gap-1 pb-0">
                        <h2 className="text-lg font-bold">Reservar horario</h2>
                        <p className="text-xs text-default-500">Seleccioná el día, horario y duración</p>
                    </CardHeader>
                    <CardBody className="gap-6">
                        {/* Selector de modo: reserva única o turno fijo */}
                        <div className="flex gap-2">
                            <button
                                type="button"
                                onClick={() => { setMode("single"); setRecurringResult(null); }}
                                className={`flex-1 rounded-lg border px-4 py-2 text-sm font-medium transition-all ${mode === "single"
                                    ? "border-primary bg-primary/10 text-primary"
                                    : "border-divider hover:border-primary"
                                    }`}
                            >
                                Reserva única
                            </button>
                            <button
                                type="button"
                                onClick={() => { setMode("recurring"); setRecurringResult(null); }}
                                className={`flex-1 rounded-lg border px-4 py-2 text-sm font-medium transition-all ${mode === "recurring"
                                    ? "border-primary bg-primary/10 text-primary"
                                    : "border-divider hover:border-primary"
                                    }`}
                            >
                                Turno fijo (semanal)
                            </button>
                        </div>

                        {/* Step 1: Date Selector - Horizontal scroll of days */}
                        <div>
                            <p className="mb-3 text-sm font-semibold text-default-700">
                                {mode === "recurring" ? "1. Elegí el día de la semana" : "1. Elegí el día"}
                            </p>
                            <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-hide">
                                {days.map((day) => {
                                    const isSelected = day.toDateString() === selectedDate.toDateString();
                                    const isDayToday = isArToday(day);
                                    // Habilitación según disponibilidad real (misma fuente que las horas)
                                    const dayHasSlots = dayHasAvailableSlots(day);
                                    return (
                                        <button
                                            key={day.toISOString()}
                                            onClick={() => { if (dayHasSlots) { setSelectedDate(day); setSelectedSlot(null); setStep("select"); } }}
                                            disabled={!dayHasSlots}
                                            className={`flex min-w-[70px] flex-col items-center rounded-xl px-3 py-3 transition-all ${isSelected
                                                ? "bg-primary text-white shadow-md"
                                                : dayHasSlots
                                                    ? "bg-default-100 hover:bg-default-200"
                                                    : "bg-default-50 text-default-300 cursor-not-allowed opacity-50"
                                                }`}
                                        >
                                            <span className="text-[10px] font-medium uppercase">
                                                {isDayToday ? "Hoy" : DAYS_ES[day.getDay()]}
                                            </span>
                                            <span className="text-xl font-bold">{day.getDate()}</span>
                                            <span className="text-[10px]">
                                                {MONTHS_ES[day.getMonth()].slice(0, 3)}
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        {/* Step 2: Time Slots */}
                        <div>
                            <p className="mb-3 text-sm font-semibold text-default-700">2. Elegí la hora de inicio</p>
                            {!schedule ? (
                                <div className="rounded-lg bg-warning/10 p-4 text-center text-sm text-warning">
                                    La instalación está cerrada este día
                                </div>
                            ) : timeSlots.length === 0 ? (
                                <div className="rounded-lg bg-danger/10 p-4 text-center text-sm text-danger">
                                    No hay horarios disponibles para hoy. Seleccioná otro día.
                                </div>
                            ) : (
                                <div className="grid grid-cols-4 gap-2 sm:grid-cols-6 md:grid-cols-8">
                                    {timeSlots.map((slot) => {
                                        const slotTime = typeof slot === "string" ? slot : slot.time;
                                        const slotAvailable = typeof slot === "string" ? true : slot.available;
                                        const isSelected = slotTime === selectedSlot;
                                        return (
                                            <button
                                                key={slotTime}
                                                onClick={() => { if (slotAvailable) { setSelectedSlot(slotTime); setStep("select"); } }}
                                                disabled={!slotAvailable}
                                                className={`rounded-lg border px-2 py-2.5 text-sm font-medium transition-all ${isSelected
                                                    ? "border-primary bg-primary text-white shadow-sm"
                                                    : slotAvailable
                                                        ? "border-divider bg-background hover:border-primary hover:text-primary"
                                                        : "border-divider bg-default-100 text-default-300 cursor-not-allowed line-through"
                                                    }`}
                                            >
                                                {formatTime12h(slotTime)}
                                            </button>
                                        );
                                    })}
                                </div>
                            )}
                        </div>

                        {/* Step 3: Duration */}
                        {selectedSlot && (
                            <div>
                                <p className="mb-3 text-sm font-semibold text-default-700">3. Duración</p>
                                <div className="flex flex-wrap gap-2">
                                    {durationOptions.map((d) => (
                                        <button
                                            key={d}
                                            onClick={() => setDuration(d)}
                                            className={`rounded-lg border px-4 py-2 text-sm font-medium transition-all ${d === duration
                                                ? "border-primary bg-primary/10 text-primary"
                                                : "border-divider hover:border-primary"
                                                }`}
                                        >
                                            {d} min
                                        </button>
                                    ))}
                                </div>
                            </div>
                        )}

                        {/* Turno fijo: aviso de las 4 ocurrencias */}
                        {mode === "recurring" && selectedSlot && (
                            <div className="rounded-lg bg-primary/5 px-4 py-3 text-sm text-default-600">
                                Se reservarán las próximas <strong>8</strong> fechas de los{" "}
                                {selectedDate.toLocaleDateString("es-AR", { weekday: "long" })}. Las que no estén
                                disponibles se omitirán y te avisaremos cuáles.
                            </div>
                        )}

                        {/* Summary & Confirm */}
                        {selectedSlot && !recurringResult && (
                            <>
                                <Divider />
                                <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                                    <div className="space-y-1">
                                        <p className="text-sm font-semibold text-default-700">
                                            {mode === "recurring" ? "Resumen del turno fijo" : "Resumen de tu reserva"}
                                        </p>
                                        <div className="flex flex-wrap items-center gap-3 text-sm text-default-600">
                                            <span className="flex items-center gap-1">
                                                📅 {mode === "recurring"
                                                                ? `Todos los ${recurringFirstDayAr(selectedSlot).toLocaleDateString("es-AR", { weekday: "long", timeZone: "UTC" })}`
                                                    : selectedDate.toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long" })}
                                            </span>
                                            <span className="flex items-center gap-1">
                                                🕐 {formatTime12h(selectedSlot)} - {formatTime12h(endTime)}
                                            </span>
                                            <span className="flex items-center gap-1">
                                                ⏱️ {duration} min
                                            </span>
                                        </div>
                                        <p className="text-xl font-bold text-success">
                                                        {formatPoints(price)} {mode === "recurring" && <span className="text-xs font-normal text-default-400">por fecha</span>}
                                        </p>
                                                    <p className="text-xs text-default-400">Precio del turno · 1 crédito = $1</p>
                                                    {isAuthenticated && (
                                                        <p className="mt-1 text-xs text-default-500">
                                                            Tu saldo: <span className="font-semibold text-foreground">{formatPoints(balance)}</span>
                                                            {" · "}
                                                            <Link href="/wallet" className="text-primary hover:underline">Mi billetera</Link>
                                                        </p>
                                                    )}
                                                    {mode === "recurring" && isAuthenticated && (
                                                        <p className="mt-1 text-xs text-default-500">
                                                            Al crearlo elegís si pagás todas las fechas, solo la próxima o cada una después.
                                                        </p>
                                                    )}
                                    </div>

                                    <div className="flex flex-col gap-2">
                                        <Textarea
                                            placeholder="Notas (opcional)"
                                            variant="bordered"
                                            size="sm"
                                            value={notes}
                                            onValueChange={setNotes}
                                            className="max-w-xs"
                                            minRows={1}
                                        />
                                        {mode === "single" ? (
                                            <Button
                                                color="primary"
                                                size="lg"
                                                onPress={handleBooking}
                                                isLoading={createBooking.isPending}
                                                            isDisabled={isAuthenticated && (balanceLoading || balance < price)}
                                                startContent={<CheckIcon className="h-4 w-4" />}
                                                className="font-semibold"
                                            >
                                                {isAuthenticated ? "Confirmar Reserva" : "Iniciar sesión para reservar"}
                                            </Button>
                                        ) : (
                                            <Button
                                                color="primary"
                                                size="lg"
                                                onPress={handleRecurringBooking}
                                                    isLoading={createRecurring.isPending}
                                                startContent={<CheckIcon className="h-4 w-4" />}
                                                className="font-semibold"
                                            >
                                                    {isAuthenticated ? "Crear turno fijo (8 fechas)" : "Iniciar sesión para reservar"}
                                            </Button>
                                        )}
                                    </div>
                                </div>

                                            {/* Reserva única: se paga al confirmar. Sin saldo, se bloquea (R2.2, R2.6) */}
                                            {mode === "single" && isAuthenticated && !balanceLoading && price > 0 && balance < price && (
                                                <InsufficientBalance needed={price} available={balance} />
                                            )}
                                            {createBooking.isError && !(mode === "single" && balance < price) && (
                                    <p className="text-center text-sm text-danger">
                                        {(createBooking.error as any)?.message || "Error al crear la reserva"}
                                    </p>
                                )}
                                {createRecurring.isError && (
                                    <p className="text-center text-sm text-danger">
                                        {(createRecurring.error as any)?.message || "Error al crear el turno fijo"}
                                    </p>
                                )}
                            </>
                        )}

                        {/* Resultado del turno fijo */}
                        {recurringResult && (
                            <>
                                <Divider />
                                <div className="rounded-lg bg-success/10 p-4">
                                    <p className="text-sm font-semibold text-success">
                                        Turno fijo creado: {recurringResult.createdCount} reserva{recurringResult.createdCount !== 1 ? "s" : ""} confirmada{recurringResult.createdCount !== 1 ? "s" : ""}.
                                    </p>
                                    <p className="mt-1 text-xs text-default-600">
                                        {recurringResult.paidCount === 0
                                            ? "Ninguna fecha pagada: pagalas desde «Mis reservas», hasta 24 h antes de cada una."
                                            : recurringResult.paidCount === recurringResult.createdCount
                                                ? `Pagaste todas las fechas: ${formatPoints(recurringResult.paidTotal)}.`
                                                : `Pagaste la próxima fecha (${formatPoints(recurringResult.paidTotal)}). Las otras ${recurringResult.createdCount - recurringResult.paidCount} las pagás desde «Mis reservas».`}
                                    </p>
                                    {recurringResult.skippedCount > 0 && (
                                        <div className="mt-2">
                                            <p className="text-xs text-default-600">
                                                {recurringResult.skippedCount} fecha{recurringResult.skippedCount !== 1 ? "s" : ""} no se pudo reservar:
                                            </p>
                                            <ul className="mt-1 space-y-0.5">
                                                {recurringResult.skipped.map((s) => (
                                                    <li key={s.date} className="text-xs text-default-500">
                                                        • {s.date}: {s.reason}
                                                    </li>
                                                ))}
                                            </ul>
                                        </div>
                                    )}
                                    <Button
                                        size="sm"
                                        color="primary"
                                        variant="flat"
                                        className="mt-3"
                                        onPress={() => router.push("/bookings")}
                                    >
                                        Ver mis reservas
                                    </Button>
                                </div>
                            </>
                        )}
                    </CardBody>
                </Card>

                {/* Pricing Info: solo las tarifas del día seleccionado */}
                {(() => {
                    const dayPricing = (facility.pricing || []).filter(
                        (p) => p.dayOfWeek === null || p.dayOfWeek === undefined || p.dayOfWeek === dayOfWeek,
                    );
                    if (dayPricing.length === 0) return null;
                    return (
                        <Card className="mt-4 shadow-sm">
                            <CardBody>
                                <p className="mb-3 text-sm font-semibold text-default-700">
                                    Tarifas del {selectedDate.toLocaleDateString("es-AR", { weekday: "long" })}
                                </p>
                                <div className="flex flex-wrap gap-3">
                                    {dayPricing.map((price) => (
                                        <div
                                            key={price.id}
                                            className="flex items-center gap-2 rounded-lg bg-default-100 px-3 py-2"
                                        >
                                            <ClockIcon className="h-3.5 w-3.5 text-default-500" />
                                            <span className="text-sm">{formatTime12h(price.startTime)} - {formatTime12h(price.endTime)}</span>
                                            <Chip size="sm" color="success" variant="flat">
                                                {formatPoints(finalPricePerTurn(price))} por turno
                                            </Chip>
                                        </div>
                                    ))}
                                </div>
                            </CardBody>
                        </Card>
                    );
                })()}

                            {/* Alternativas en otras canchas DEL MISMO DEPORTE: día entero sin turnos u horas ocupadas */}
                            <OtherAvailableFacilities
                                venueId={facility.venue?.id ?? ""}
                                sportId={facility.sport?.id ?? ""}
                                excludeId={facility.id}
                                date={dateStr}
                                dayLabel={selectedDate.toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long" })}
                                daySlots={timeSlots}
                                dayHasAvailability={dayHasAvailableSlots(selectedDate)}
                                onPick={(fid) => {
                                    router.push(`/facilities/${fid}`);
                                }}
                            />
                    </>
                )}
            </main>

            {/* Aviso: el turno empieza en menos de 24h, no se podrá cancelar */}
            <RecurringPayModal
                isOpen={payChoiceOpen}
                onClose={() => setPayChoiceOpen(false)}
                pricePerDate={price}
                dates={8}
                balance={balance}
                firstWithin24h={startsWithinCancelWindow}
                isLoading={createRecurring.isPending}
                error={createRecurring.isError ? ((createRecurring.error as Error)?.message ?? "No se pudo crear el turno fijo") : null}
                onConfirm={confirmRecurringBooking}
            />

            <Modal isOpen={isTodayWarnOpen} onClose={onTodayWarnClose} placement="center" size="md">
                <ModalContent>
                    <ModalHeader className="flex items-center gap-2">
                        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-warning/15">
                            <ExclamationTriangleIcon className="h-5 w-5 text-warning" />
                        </span>
                        No vas a poder cancelar
                    </ModalHeader>
                    <ModalBody>
                        {pendingAction === "recurring" ? (
                            <>
                                <p className="text-sm text-default-700">
                                    La <span className="font-semibold">primera fecha</span> de tu turno fijo empieza en <span className="font-semibold">menos de 24 horas</span>.
                                </p>
                                <p className="text-sm text-default-600">
                                    Las reservas solo se pueden cancelar con al menos 24 horas de anticipación al inicio del turno.
                                    Como esa primera fecha está dentro de ese plazo, <span className="font-semibold">no vas a poder cancelarla</span> una
                                    vez confirmada. El resto de las fechas futuras sí se podrán cancelar.
                                </p>
                                <p className="text-sm text-default-600">
                                    ¿Querés continuar y crear el turno fijo?
                                </p>
                            </>
                        ) : (
                            <>
                                    <p className="text-sm text-default-700">
                                        Este turno empieza en <span className="font-semibold">menos de 24 horas</span>.
                                    </p>
                                    <p className="text-sm text-default-600">
                                        Las reservas solo se pueden cancelar con al menos 24 horas de anticipación al inicio del turno.
                                        Como este turno está dentro de ese plazo, <span className="font-semibold">no vas a poder cancelarlo</span> una
                                        vez confirmado el pago.
                                    </p>
                                    <p className="text-sm text-default-600">
                                        ¿Querés continuar con el pago de la reserva?
                                    </p>
                            </>
                        )}
                    </ModalBody>
                    <ModalFooter>
                        <Button variant="light" onPress={onTodayWarnClose}>
                            Volver
                        </Button>
                        <Button
                            color="primary"
                            onPress={handleConfirmToday}
                            isLoading={pendingAction === "recurring" ? createRecurring.isPending : createBooking.isPending}
                            startContent={<CheckIcon className="h-4 w-4" />}
                        >
                            {pendingAction === "recurring" ? "Aceptar y crear" : "Aceptar y pagar"}
                        </Button>
                    </ModalFooter>
                </ModalContent>
            </Modal>
        </div>
    );
}

/**
 * Muestra las OTRAS canchas del mismo complejo que SÍ tienen turnos libres en
 * la fecha dada. Evita tener que volver al listado para probar cancha por cancha.
 */
function OtherAvailableFacilities({
    venueId,
    sportId,
    excludeId,
    date,
    dayLabel,
    daySlots,
    dayHasAvailability,
    onPick,
}: {
    venueId: string;
        sportId: string;
    excludeId: string;
    date: string;
    dayLabel: string;
        daySlots: { time: string; available: boolean; reason?: "past" | "booked" | "blocked" }[];
        dayHasAvailability: boolean;
    onPick: (facilityId: string) => void;
}) {
    // Solo canchas del MISMO deporte (no tiene sentido sugerir pádel si buscás fútbol)
    const { data: siblings } = useFacilities({ venueId, sportId, bookableOnly: "true" });

    const others = useMemo(
        () => (siblings || []).filter((f) => f.id !== excludeId),
        [siblings, excludeId],
    );
    const othersById = useMemo(() => {
        const m = new Map<string, Facility>();
        others.forEach((f) => m.set(f.id, f));
        return m;
    }, [others]);

    // Disponibilidad de las canchas del mismo deporte en UNA sola llamada
    const { byFacility, isLoading: stillLoading } = useAvailabilitySummary(date, { venueId, sportId });

    // Horas de ESTA cancha ocupadas por reserva/bloqueo (futuras, no las que ya pasaron)
    const occupiedTimes = useMemo(
        () => daySlots.filter((s) => s.reason === "booked" || s.reason === "blocked").map((s) => s.time),
        [daySlots],
    );

    // Para cada hora ocupada, qué otras canchas la tienen libre
    const alternativesByTime = useMemo(() => {
        return occupiedTimes
            .map((time) => {
                const facilities = others.filter((f) => byFacility.get(f.id)?.freeSlots?.includes(time));
                return { time, facilities };
            })
            .filter((x) => x.facilities.length > 0);
    }, [occupiedTimes, others, byFacility]);

    // Caso día entero sin turnos: canchas con cualquier disponibilidad
    const availableOnes = others.filter((f) => byFacility.get(f.id)?.hasFreeSlots);

    if (stillLoading) {
        return (
            <Card className="mt-4 shadow-sm">
                <CardBody className="flex items-center justify-center py-6">
                    <Spinner size="sm" />
                </CardBody>
            </Card>
        );
    }

    // CASO 1: la cancha no tiene ningún turno ese día -> sugerir canchas con disponibilidad
    if (!dayHasAvailability) {
        if (availableOnes.length === 0) return null;
        return (
            <Card className="mt-4 border border-success/30 shadow-sm">
                <CardBody className="gap-3">
                    <div>
                        <p className="text-sm font-bold">Otras canchas disponibles</p>
                        <p className="text-xs text-default-500">En este complejo, para el {dayLabel}</p>
                    </div>
                    <div className="flex flex-col gap-2">
                        {availableOnes.map((f: Facility) => (
                            <button
                                key={f.id}
                                onClick={() => onPick(f.id)}
                                className="flex items-center justify-between gap-3 rounded-lg border border-divider bg-background px-3 py-2.5 text-left transition-colors hover:border-success hover:bg-success/5"
                            >
                                <div className="min-w-0">
                                    <p className="truncate text-sm font-medium">{f.name}</p>
                                    <p className="text-xs text-default-500">{f.sport?.name}</p>
                                </div>
                                <Chip size="sm" color="success" variant="flat">Disponible</Chip>
                            </button>
                        ))}
                    </div>
                </CardBody>
            </Card>
        );
    }

    // CASO 2: hay horas ocupadas por reserva -> mostrar alternativas por hora
    if (alternativesByTime.length === 0) return null;

    return (
        <Card className="mt-4 border border-warning/40 shadow-sm">
            <CardBody className="gap-3">
                <div>
                    <p className="text-sm font-bold">¿Buscás un horario ocupado?</p>
                    <p className="text-xs text-default-500">
                        Estos horarios ya están reservados en esta cancha, pero hay otras libres a esa hora
                    </p>
                </div>
                <div className="flex flex-col gap-3">
                    {alternativesByTime.map(({ time, facilities }) => (
                        <div key={time} className="rounded-lg bg-default-50 p-3">
                            <p className="mb-2 text-sm font-semibold">{formatTime12h(time)}</p>
                            <div className="flex flex-wrap gap-2">
                                {facilities.map((f) => (
                                    <button
                                        key={f.id}
                                        onClick={() => onPick(f.id)}
                                        className="flex items-center gap-2 rounded-lg border border-divider bg-background px-3 py-1.5 text-left transition-colors hover:border-success hover:bg-success/5"
                                    >
                                        <span className="text-sm font-medium">{othersById.get(f.id)?.name}</span>
                                        <Chip size="sm" color="success" variant="flat">Libre</Chip>
                                    </button>
                                ))}
                            </div>
                        </div>
                    ))}
                </div>
            </CardBody>
        </Card>
    );
}
