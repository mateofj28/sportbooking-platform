/** Validación de fotos subidas por el usuario (ej. fotos de profesores). */

export const PHOTO_MAX_BYTES = 5 * 1024 * 1024;

export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

/** Devuelve `null` si el archivo es válido; si no, un mensaje en español. */
export function validatePhotoFile(file: { type: string; size: number }): string | null {
  if (!(PHOTO_TYPES as readonly string[]).includes(file.type)) {
    return "Formato no permitido. Usá JPG, PNG o WebP";
  }
  if (file.size > PHOTO_MAX_BYTES) {
    return "La imagen supera los 5 MB";
  }
  return null;
}
