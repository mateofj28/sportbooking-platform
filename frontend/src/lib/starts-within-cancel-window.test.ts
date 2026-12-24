import { describe, expect, it } from "vitest";
import * as fc from "fast-check";
import { startsWithinCancelWindow } from "@/lib/ajustes-textos";

const H24 = 24 * 60 * 60 * 1000;
const NUM_RUNS = 100;

describe("startsWithinCancelWindow", () => {
    // Feature: ajustes-ux-voseo, Property 3: startsWithinCancelWindow es verdadero sii startMs - nowMs < 24 h
    // **Validates: Requirements 15.1, 15.4**
    it("Feature: ajustes-ux-voseo, Property 3: verdadero sii startMs - nowMs < 24 h", () => {
        fc.assert(
            fc.property(
                fc.integer({ min: 0, max: 4_000_000_000_000 }),
                fc.integer({ min: -3 * H24, max: 3 * H24 }),
                (nowMs, delta) => {
                    expect(startsWithinCancelWindow(nowMs + delta, nowMs)).toBe(delta < H24);
                },
            ),
            { numRuns: NUM_RUNS },
        );
    });

    it("Feature: ajustes-ux-voseo, Property 3: bordes exactos de 24 h", () => {
        fc.assert(
            fc.property(fc.integer({ min: 0, max: 4_000_000_000_000 }), (nowMs) => {
                expect(startsWithinCancelWindow(nowMs + H24 - 1, nowMs)).toBe(true);
                expect(startsWithinCancelWindow(nowMs + H24, nowMs)).toBe(false);
                expect(startsWithinCancelWindow(nowMs + H24 + 1, nowMs)).toBe(false);
            }),
            { numRuns: NUM_RUNS },
        );
    });
});
