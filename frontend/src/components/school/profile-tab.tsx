"use client";

// Perfil de la escuela: nombre, descripción, logo, teléfono de contacto y grupo general de WhatsApp (F23).
import { Button, Input, Textarea } from "@heroui/react";
import { useEffect, useState } from "react";
import { ImageUpload } from "@/components/shared/image-upload";
import { PhoneInput } from "@/components/shared/phone-input";
import { useUpdateSchoolProfile, type SchoolPanel } from "@/hooks/use-schools";
import { splitPhone } from "@/lib/phone";
import { SCHOOL_LIMITS, WHATSAPP_GROUP_RE } from "@/lib/schools";
import { useToastStore } from "@/stores/toast-store";

export function SchoolProfileTab({ school, canEdit }: { school: SchoolPanel; canEdit: boolean }) {
    const save = useUpdateSchoolProfile();
    const addToast = useToastStore((x) => x.addToast);
    const [f, setF] = useState({ name: "", description: "", logoUrl: "", phone: "", whatsapp: "" });
    const [code, setCode] = useState("+54");
    const [phoneError, setPhoneError] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        const p = splitPhone(school.phone);
        setCode(p.code);
        setF({ name: school.name, description: school.description ?? "", logoUrl: school.logoUrl ?? "", phone: p.number, whatsapp: school.whatsappGroupUrl ?? "" });
    }, [school]);

    const onSave = () => {
        const name = f.name.trim();
        if (name.length < SCHOOL_LIMITS.nameMin || name.length > SCHOOL_LIMITS.nameMax) { setError(`El nombre tiene que tener entre ${SCHOOL_LIMITS.nameMin} y ${SCHOOL_LIMITS.nameMax} caracteres`); return; }
        if (f.whatsapp.trim() && !WHATSAPP_GROUP_RE.test(f.whatsapp.trim())) { setError("El grupo de WhatsApp tiene que ser un link de invitación (https://chat.whatsapp.com/...)"); return; }
        if (phoneError) return;
        setError(null);
        save.mutate({
            schoolId: school.schoolId, name, description: f.description, logoUrl: f.logoUrl,
            phone: f.phone.trim() ? `${code} ${f.phone.trim()}` : "", whatsapp: f.whatsapp.trim(),
        }, { onSuccess: () => addToast("Perfil de la escuela guardado"), onError: (e) => setError(e.message) });
    };

    return (
        <div className="max-w-2xl space-y-4 pt-2">
            <div className="grid gap-4 sm:grid-cols-[160px_1fr]">
                <ImageUpload value={f.logoUrl} onChange={(url) => setF({ ...f, logoUrl: url })} bucket="schools"
                    ownerId={school.schoolId} label="Logo" heightClass="h-40" />
                <div className="space-y-3">
                    <Input label="Nombre" variant="bordered" isRequired isReadOnly={!canEdit} maxLength={SCHOOL_LIMITS.nameMax}
                        value={f.name} onValueChange={(v) => setF({ ...f, name: v })} />
                    <PhoneInput label="Teléfono de contacto" value={f.phone} onChange={(v) => setF({ ...f, phone: v })}
                        countryCode={code} onCountryCodeChange={setCode} error={phoneError} onError={setPhoneError} />
                </div>
            </div>
            <Textarea label="Descripción" variant="bordered" minRows={3} isReadOnly={!canEdit} maxLength={SCHOOL_LIMITS.description}
                value={f.description} onValueChange={(v) => setF({ ...f, description: v })}
                description={`${f.description.length}/${SCHOOL_LIMITS.description}`} />
            <Input label="Grupo general de WhatsApp (opcional)" variant="bordered" isReadOnly={!canEdit}
                placeholder="https://chat.whatsapp.com/..." value={f.whatsapp} onValueChange={(v) => setF({ ...f, whatsapp: v })}
                description="Lo ven los padres con un alumno activo en la escuela." />
            {error && <p role="alert" className="text-sm text-danger">{error}</p>}
            {canEdit && <Button color="primary" isLoading={save.isPending} onPress={onSave}>Guardar perfil</Button>}
        </div>
    );
}
