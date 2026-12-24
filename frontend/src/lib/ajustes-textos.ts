/**
 * Textos armados con datos (turno fijo, pago, horario ocupado, cancelación).
 * Funciones puras, en voseo. Las fechas van en hora de Argentina (lib/datetime.ts).
 */
import { formatClock, formatDateAr } from "@/lib/datetime";
import { formatPoints } from "@/lib/points";

const CANCEL_WINDOW_MS = 24 * 60 * 60 * 1000;

/** Plural en minúscula: 0=Lunes … 6=Domingo -> "lunes", "martes", … */
export const WEEKDAY_PLURAL = [
    "lunes",
    "martes",
    "miércoles",
    "jueves",
    "viernes",
    "sábados",
    "domingos",
] as const;

/** Req. 5.5: texto del turno fijo con el día elegido (0=Lunes … 6=Domingo). */
export function recurringDatesText(dayOfWeek: number): string {
    const day = WEEKDAY_PLURAL[dayOfWeek];
    if (!day) throw new RangeError("dayOfWeek debe estar entre 0 y 6");
    return `Se reservarán las próximas 8 fechas de los ${day}. Aquellas que no estén disponibles se omitirán. (Te vamos a avisar)`;
}

/** Req. 6.2: "63,000 créditos por las 8 fechas." (el sufijo "créditos" lo pone formatPoints). */
export function payAllDescription(pricePerDate: number, dates: number): string {
    return `${formatPoints(pricePerDate * dates)} por las ${dates} fechas.`;
}

/** Req. 6.3: "8,000 créditos. Al resto las pagás después." */
export function payNextDescription(pricePerDate: number): string {
    return `${formatPoints(pricePerDate)}. Al resto las pagás después.`;
}

/** Req. 7.3: `time` en formato "HH:mm". */
export function slotTakenMessage(time: string): string {
    return `El turno de las ${formatClock(time)} ya no está disponible. Elegí otro horario.`;
}

/** Req. 15.1 y 15.4: el inicio está a menos de 24 h de `nowMs` (pasar serverNow()). */
export function startsWithinCancelWindow(startMs: number, nowMs: number): boolean {
    return startMs - nowMs < CANCEL_WINDOW_MS;
}

/** Req. 16.1 a 16.3: texto del modal de cancelación de una reserva. */
export function cancelBookingText(input: {
    facilityName: string;
    startDatetime: string;
    paid: boolean;
    totalPrice: number;
}): string {
    // es-AR devuelve "miércoles, 23 de diciembre de 2026": se quita la coma tras el día.
    const date = formatDateAr(input.startDatetime).replace(",", "");
    const base = `¿Querés cancelar la reserva en ${input.facilityName} el día ${date}? Esta acción no se puede deshacer.`;
    return input.paid
        ? `${base} (Al aceptar te devolvemos ${formatPoints(input.totalPrice)} a tu billetera)`
        : base;
}
