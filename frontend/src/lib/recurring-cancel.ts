import { formatPoints } from "@/lib/points";

/**
 * Resumen de lo que pasa al cancelar un turno fijo (serie).
 *
 * OJO: replica el filtro de la Edge Function
 * `supabase/functions/cancel-recurring/index.ts`. Si una cambia, hay que cambiar la otra
 * en el mismo commit.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

export interface SeriesBookingLite {
  /** 'CONFIRMED' | 'CANCELLED' | 'COMPLETED' | … */
  status: string;
  /** 'PAID' | 'PENDING' */
  paymentStatus?: string;
  /** ISO UTC */
  startDatetime: string;
  totalPrice?: number;
}

export interface SeriesCancelSummary {
  /** Fechas que se cancelarían. */
  count: number;
  /** Créditos que se devuelven (suma de lo pagado en esas fechas). */
  refundTotal: number;
  /** Cuántas de esas fechas están pagadas. */
  paidCount: number;
}

/**
 * Replica el filtro de cancel-recurring:
 * status = CONFIRMED y start >= (clientRules ? now + 24 h : now).
 */
export function summarizeSeriesCancel(
  bookings: SeriesBookingLite[],
  nowMs: number,
  clientRules: boolean,
): SeriesCancelSummary {
  const cutoff = nowMs + (clientRules ? DAY_MS : 0);
  let count = 0;
  let paidCount = 0;
  let refundTotal = 0;

  for (const b of bookings) {
    if (b.status !== "CONFIRMED") continue;
    if (!(new Date(b.startDatetime).getTime() >= cutoff)) continue;
    count += 1;
    if (b.paymentStatus === "PAID") {
      paidCount += 1;
      refundTotal += Number(b.totalPrice) || 0;
    }
  }

  return { count, refundTotal, paidCount };
}

export function seriesCancelText(s: SeriesCancelSummary): string {
  let text =
    `Se cancelarán todas las reservas posteriores de este turno fijo (${s.count} próximas). ` +
    "Las reservas pasadas no se modifican, y las reservas que empiezan en menos de 24hs se mantienen.";
  if (s.refundTotal > 0) {
    text += ` Por las fechas que ya fueron abonadas (y canceladas) se te devuelven ${formatPoints(s.refundTotal)}.`;
  }
  text += " Esta acción no se puede deshacer.";
  return text;
}
