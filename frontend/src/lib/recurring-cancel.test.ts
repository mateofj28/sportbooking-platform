import { describe, it, expect } from "vitest";
import * as fc from "fast-check";
import { summarizeSeriesCancel, seriesCancelText, type SeriesBookingLite } from "@/lib/recurring-cancel";
import { formatPoints } from "@/lib/points";

const HOUR_MS = 60 * 60 * 1000;
const NOW = Date.UTC(2026, 5, 15, 15, 0, 0);

const bookingArb = fc.record({
  status: fc.constantFrom("CONFIRMED", "CANCELLED", "COMPLETED", "PENDING"),
  paymentStatus: fc.constantFrom("PAID", "PENDING"),
  // Inicios alrededor de now ± 72 h (incluye los bordes exactos de 0 y 24 h).
  offsetH: fc.oneof(fc.integer({ min: -72, max: 72 }), fc.constantFrom(0, 24, -24)),
  offsetMs: fc.constantFrom(0, 0, -1, 1, 1234),
  totalPrice: fc.integer({ min: 0, max: 500000 }),
});

describe("recurring-cancel", () => {
  it("Feature: ajustes-ux-voseo, Property 1: resumen y texto de cancelación de serie", () => {
    // **Validates: Requirements 17.1, 17.2, 17.3, 17.4, 17.5, 17.6, 17.7**
    fc.assert(
      fc.property(fc.array(bookingArb, { maxLength: 12 }), fc.boolean(), (rows, clientRules) => {
        const bookings: SeriesBookingLite[] = rows.map((r) => ({
          status: r.status,
          paymentStatus: r.paymentStatus,
          startDatetime: new Date(NOW + r.offsetH * HOUR_MS + r.offsetMs).toISOString(),
          totalPrice: r.totalPrice,
        }));

        // Modelo independiente del filtro de cancel-recurring.
        const minStart = NOW + (clientRules ? 24 * HOUR_MS : 0);
        const affected = rows.filter(
          (r) => r.status === "CONFIRMED" && NOW + r.offsetH * HOUR_MS + r.offsetMs >= minStart,
        );
        const paid = affected.filter((r) => r.paymentStatus === "PAID");
        const expectedRefund = paid.reduce((acc, r) => acc + r.totalPrice, 0);

        const summary = summarizeSeriesCancel(bookings, NOW, clientRules);
        expect(summary.count).toBe(affected.length);
        expect(summary.paidCount).toBe(paid.length);
        expect(summary.refundTotal).toBe(expectedRefund);

        const text = seriesCancelText(summary);
        expect(text).toContain(String(summary.count));
        const refundPhrase = `se te devuelven ${formatPoints(expectedRefund)}`;
        if (expectedRefund > 0) expect(text).toContain(refundPhrase);
        else expect(text).not.toContain("se te devuelven");
        expect(text.endsWith("Esta acción no se puede deshacer.")).toBe(true);
      }),
      { numRuns: 200 },
    );
  });
});
