import { describe, it, expect } from "vitest";
import * as fc from "fast-check";
import { payAllDescription, payNextDescription } from "@/lib/ajustes-textos";
import { formatPoints } from "@/lib/points";

describe("pay descriptions", () => {
    // Feature: ajustes-ux-voseo, Property 5: las descripciones de pago contienen el monto y la cantidad de fechas
    // **Validates: Requirements 6.2, 6.3**
    it("Feature: ajustes-ux-voseo, Property 5: payAllDescription y payNextDescription incluyen monto y cantidad", () => {
        fc.assert(
            fc.property(
                fc.integer({ min: 0, max: 10_000_000 }),
                fc.integer({ min: 1, max: 100 }),
                (p, n) => {
                    const all = payAllDescription(p, n);
                    expect(all).toContain(formatPoints(p * n));
                    expect(all).toContain(String(n));
                    expect(payNextDescription(p)).toContain(formatPoints(p));
                },
            ),
            { numRuns: 100 },
        );
    });
});
