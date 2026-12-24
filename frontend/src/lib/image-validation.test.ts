import { describe, it, expect } from "vitest";
import * as fc from "fast-check";
import { validatePhotoFile, PHOTO_MAX_BYTES, PHOTO_TYPES } from "./image-validation";

const MAX = 5 * 1024 * 1024;

const typeArb = fc.oneof(
  fc.constantFrom(...PHOTO_TYPES),
  fc.constantFrom("image/gif", "image/svg+xml", "application/pdf", "", "IMAGE/JPEG"),
  fc.string(),
);

const sizeArb = fc.oneof(
  fc.constantFrom(0, 1, MAX - 1, MAX, MAX + 1, MAX * 2),
  fc.integer({ min: MAX - 5, max: MAX + 5 }),
  fc.integer({ min: 0, max: 20 * 1024 * 1024 }),
);

describe("validatePhotoFile", () => {
  it("usa el límite de 5 MB", () => {
    expect(PHOTO_MAX_BYTES).toBe(MAX);
  });

  // **Validates: Requirements 12.7, 12.10**
  it("Feature: ajustes-ux-voseo, Property 7: null sii el tipo es JPG/PNG/WebP y el tamaño <= 5 MB; si no, mensaje no vacío", () => {
    fc.assert(
      fc.property(typeArb, sizeArb, (type, size) => {
        const result = validatePhotoFile({ type, size });
        const valid = (PHOTO_TYPES as readonly string[]).includes(type) && size <= MAX;
        if (valid) {
          expect(result).toBeNull();
        } else {
          expect(typeof result).toBe("string");
          expect((result as string).trim().length).toBeGreaterThan(0);
        }
      }),
      { numRuns: 200 },
    );
  });
});
