// ============================================================
// lib/whatsapp.ts
// Link para abrir un chat de WhatsApp con un mensaje escrito (wa.me). Gratis: el mensaje sale del
// WhatsApp del propio entrenador, la app no envía nada (spec alumnos-mensajes).
// El teléfono se guarda como "+<código> <número>" (ver negocio.md, Perfil del usuario).
// ============================================================

/** Número en formato internacional para wa.me (solo dígitos), o null si no hay teléfono válido. */
export function whatsappNumber(phone: string | null | undefined): string | null {
    const digits = (phone ?? "").replace(/\D/g, "");
    if (digits.length < 8) return null;
    // Argentina: WhatsApp pide el 9 después del 54 en los celulares (54 9 + área + número)
    if (digits.startsWith("54") && !digits.startsWith("549") && digits.length === 12) return `549${digits.slice(2)}`;
    return digits;
}

/** URL de wa.me con el texto ya escrito, o null si el alumno no tiene teléfono. */
export function whatsappUrl(phone: string | null | undefined, text?: string): string | null {
    const number = whatsappNumber(phone);
    if (!number) return null;
    const body = (text ?? "").trim();
    return `https://wa.me/${number}${body ? `?text=${encodeURIComponent(body)}` : ""}`;
}

/** URL de wa.me sin teléfono: WhatsApp deja elegir el contacto o grupo al que se envía el texto. */
export function whatsappShareUrl(text: string): string {
    return `https://wa.me/?text=${encodeURIComponent(text)}`;
}
