import { describe, it, expect } from "vitest";
import * as fc from "fast-check";
import { recurringDatesText } from "@/lib/ajustes-textos";

// 0=Lunes … 6=Domingo
const PLURALS = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábados", "domingos"];

describe("recurringDatesText", () => {
    // Feature: ajustes-ux-voseo, Property 4: el texto del turno fijo incluye el día elegido
    // **Validates: Requirements 5.5**
    it("Feature: ajustes-ux-voseo, Property 4: contiene frase fija, día en plural y aviso", () => {
        fc.assert(
            fc.property(fc.integer({ min: 0, max: 6 }), (day) => {
                const text = recurringDatesText(day);
                return (
                    text.includes("las próximas 8 fechas de los") &&
                    text.includes(PLURALS[day]) &&
                    text.includes("(Te vamos a avisar)")
                );
            }),
            { numRuns: 100 },
        );
    });
});
