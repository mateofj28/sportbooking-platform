import { describe, it, expect } from "vitest";
import * as fc from "fast-check";
import { slotTakenMessage } from "@/lib/ajustes-textos";
import { formatClock } from "@/lib/datetime";

const pad = (n: number) => String(n).padStart(2, "0");

const timeArb = fc
    .tuple(fc.integer({ min: 0, max: 23 }), fc.integer({ min: 0, max: 59 }))
    .map(([h, m]) => `${pad(h)}:${pad(m)}`);

describe("slotTakenMessage", () => {
    // Feature: ajustes-ux-voseo, Property 6: el mensaje de horario ocupado contiene la hora formateada y termina en "Elegí otro horario."
    // **Validates: Requirements 7.3**
    it("Property 6: contiene formatClock(hora) y termina en 'Elegí otro horario.'", () => {
        fc.assert(
            fc.property(timeArb, (time) => {
                const msg = slotTakenMessage(time);
                expect(msg).toContain(formatClock(time));
                expect(msg.endsWith("Elegí otro horario.")).toBe(true);
            }),
            { numRuns: 100 },
        );
    });
});
