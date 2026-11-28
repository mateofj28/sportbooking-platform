// Separa un teléfono guardado ("+54 2984 123456") en código de país y número local,
// para precargar PhoneInput. Los códigos más largos van primero (+593 antes que +5).
const CODES = ["+593", "+598", "+591", "+595", "+54", "+57", "+56", "+52", "+51", "+58", "+34", "+55", "+1"];

export function splitPhone(phone: string | null | undefined): { code: string; number: string } {
    const saved = (phone ?? "").trim();
    const code = CODES.find((c) => saved.startsWith(c));
    if (!code) return { code: "+54", number: saved };
    return { code, number: saved.slice(code.length).trim() };
}