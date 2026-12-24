import { describe, it, expect } from "vitest";
import * as fc from "fast-check";
import { cancelBookingText } from "@/lib/ajustes-textos";
import { formatPoints } from "@/lib/points";

/** Fecha en letras de Argentina armada aparte: "miércoles 23 de diciembre de 2026". */
function arLongDate(iso: string): string {
    const parts = new Intl.DateTimeFormat("es-AR", {
        timeZone: "America/Argentina/Buenos_Aires",
        weekday: "long", day: "numeric", month: "long", year: "numeric",
    }).formatToParts(new Date(iso));
    const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
    return `${get("weekday")} ${get("day")} de ${get("month")} de ${get("year")}`;
}

describe("cancelBookingText", () => {
    // Feature: ajustes-ux-voseo, Property 2: El texto de cancelación de reserva refleja el pago
    it("Feature: ajustes-ux-voseo, Property 2: refleja el pago, la cancha y la fecha", () => {
        // **Validates: Requirements 16.1, 16.2, 16.3, 16.4**
        fc.assert(
            fc.property(
                fc.stringMatching(/^[A-Za-z0-9][A-Za-z0-9 ]{0,29}$/),
                fc.date({ min: new Date("2025-01-01T00:00:00Z"), max: new Date("2030-12-31T23:59:59Z"), noInvalidDate: true }),
                fc.boolean(),
                fc.integer({ min: 0, max: 10_000_000 }),
                (facilityName, start, paid, totalPrice) => {
                    const startDatetime = start.toISOString();
                    const text = cancelBookingText({ facilityName, startDatetime, paid, totalPrice });
                    const refund = `Al aceptar te devolvemos ${formatPoints(totalPrice)}`;

                    expect(text).toContain(facilityName);
                    expect(text).toContain(arLongDate(startDatetime));
                    expect(text.includes(refund)).toBe(paid);
                    expect(text.includes("Al aceptar te devolvemos")).toBe(paid);
                    expect(text).not.toContain("Seguro que deseas");
                },
            ),
            { numRuns: 100 },
        );
    });
});
