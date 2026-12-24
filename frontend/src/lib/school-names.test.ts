import { describe, expect, it } from "vitest";
import * as fc from "fast-check";
import { fixSchoolName } from "./school-names";

const WRONG = /(?<![\p{L}\p{N}_])(Septima|septima|SEPTIMA|Octaba|octaba|OCTABA)(?![\p{L}\p{N}_])/u;

describe("fixSchoolName", () => {
  it("corrige las tres grafías", () => {
    expect(fixSchoolName("Septima")).toBe("Séptima");
    expect(fixSchoolName("septima")).toBe("séptima");
    expect(fixSchoolName("SEPTIMA")).toBe("SÉPTIMA");
    expect(fixSchoolName("Octaba")).toBe("Octava");
    expect(fixSchoolName("octaba")).toBe("octava");
    expect(fixSchoolName("OCTABA")).toBe("OCTAVA");
  });

  it("solo toca palabras completas", () => {
    expect(fixSchoolName("Septimaé")).toBe("Septimaé");
    expect(fixSchoolName("ÉSeptima")).toBe("ÉSeptima");
    expect(fixSchoolName("Octabas")).toBe("Octabas");
    expect(fixSchoolName("Escuela Septima (Octaba)")).toBe("Escuela Séptima (Octava)");
  });
});

const word = fc.constantFrom(
  "Septima", "septima", "SEPTIMA", "Octaba", "octaba", "OCTABA",
  "Séptima", "Octava", "Septimas", "xSeptima", "Septimaé", "ÉOctaba", "Escuela", "Sub", "12", "_",
);
const sep = fc.constantFrom(" ", "  ", "-", ", ", "(", ")", ".", "");

const text = fc.oneof(
  fc.string({ maxLength: 40 }),
  fc.array(fc.tuple(word, sep), { maxLength: 8 }).map((p) => p.map(([w, s]) => w + s).join("")),
);

describe("Feature: ajustes-ux-voseo, Property 9: corrección de ordinales en nombres de escuela", () => {
  // **Validates: Requirements 12.2, 12.3**
  it("el resultado no contiene Septima/Octaba como palabra completa", () => {
    fc.assert(fc.property(text, (s) => !WRONG.test(fixSchoolName(s))));
  });

  // **Validates: Requirements 12.2, 12.3**
  it("aplicarla dos veces equivale a aplicarla una", () => {
    fc.assert(
      fc.property(text, (s) => fixSchoolName(fixSchoolName(s)) === fixSchoolName(s)),
    );
  });
});
