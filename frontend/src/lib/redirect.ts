/**
 * Redirección posterior al login/registro (`?next=`).
 * Solo se aceptan rutas internas, para evitar open redirect.
 */

const MAX_NEXT_LENGTH = 300;
const BASE = "http://x";

// Caracteres de control (incluye \t, \n, \r) y DEL.
// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/;

/** Una ruta es insegura si, tal cual o decodificada, empieza como `//`, `/\` o trae control. */
function isUnsafeForm(value: string): boolean {
  if (CONTROL_CHARS.test(value)) return true;
  if (!value.startsWith("/")) return true;
  if (value.startsWith("//") || value.startsWith("/\\")) return true;
  return false;
}

export function safeNextPath(raw: string | null | undefined): string | null {
  if (typeof raw !== "string" || raw.length === 0 || raw.length > MAX_NEXT_LENGTH) {
    return null;
  }
  if (isUnsafeForm(raw)) return null;

  // Variantes codificadas (también doble codificación): ninguna forma decodificada puede ser insegura.
  let current = raw;
  for (let i = 0; i < 3; i++) {
    let decoded: string;
    try {
      decoded = decodeURIComponent(current);
    } catch {
      return null;
    }
    if (decoded === current) break;
    if (isUnsafeForm(decoded)) return null;
    current = decoded;
  }

  // Normalizada no puede cambiar de origen.
  try {
    const url = new URL(raw, BASE);
    if (url.origin !== BASE) return null;
  } catch {
    return null;
  }

  return raw;
}

/** `path?next=<encoded>` (o `&next=` si `path` ya tiene query). */
export function withNext(path: string, next: string): string {
  const sep = path.includes("?") ? "&" : "?";
  return `${path}${sep}next=${encodeURIComponent(next)}`;
}
