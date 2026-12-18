"use client";
// ============================================================
// Mi Perfil (vista de cliente). Jerarquía:
//   1. Encabezado con la identidad (avatar, nombre completo, DNI, rol, antigüedad y reservas).
//   2. Datos personales: fijos (solo lectura; los corrige el admin general, guard_profile_update 039/040).
//   3. Contacto: email y teléfono, cada uno con su "Cambiar" (modal). El email se confirma por link (040).
//   4. Seguridad: contraseña (modal).
// ============================================================
import { toAppError } from '@/lib/error-messages'
import {
    Avatar, Button, Card, CardBody, Chip, Input, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader, Spinner,
} from "@heroui/react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { useAuthStore } from "@/stores/auth-store";
import { useToastStore } from "@/stores/toast-store";
import { Navbar } from "@/components/layout/navbar";
import { PhoneInput, COUNTRY_CODES, validatePhoneNumber } from "@/components/shared/phone-input";
import {
    CameraIcon, DocumentTextIcon, EnvelopeIcon, EyeIcon, EyeSlashIcon, LockClosedIcon, PhoneIcon, ShieldCheckIcon, TrashIcon,
} from "@heroicons/react/24/outline";
import Link from "next/link";
import { DeleteAccountModal } from "@/components/shared/delete-account-modal";
import { z } from "zod";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useMyBookingStats } from "@/hooks/use-bookings";
import { formatDateShortAr } from "@/lib/datetime";
import { WHATSAPP_TOPUP_NUMBER } from "@/lib/points";
import type { User as UserType } from "@/types";

const DEFAULT_COUNTRY = "+54";
const ROLE_LABEL: Record<string, string> = {
    CLIENT: "Cliente", ADMIN: "Administrador general", VENUE_ADMIN: "Administrador de complejo", TRAINER: "Entrenador",
};

/** "+54 11 2345-6789" -> { code: "+54", local: "11 2345-6789" }. Sin código conocido: Argentina. */
function splitPhone(phone: string | null | undefined): { code: string; local: string } {
    const value = (phone ?? "").trim();
    if (!value) return { code: DEFAULT_COUNTRY, local: "" };
    // El código más largo primero (+593 antes que +59…)
    const match = [...COUNTRY_CODES]
        .sort((a, b) => b.code.length - a.code.length)
        .find((c) => value.startsWith(`${c.code} `) || value === c.code);
    if (match) return { code: match.code, local: value.slice(match.code.length).trim() };
    return { code: DEFAULT_COUNTRY, local: value.replace(/[^\d\s-]/g, "") };
}

/** "34803659" -> "34.803.659" (como figura en el documento). */
function formatDni(dni: string | null | undefined): string {
    const d = (dni ?? "").replace(/\D/g, "");
    return d ? d.replace(/\B(?=(\d{3})+(?!\d))/g, ".") : "";
}

type Profile = {
    first_name: string; last_name: string; email: string | null; dni: string | null; phone: string | null
    avatar_url: string | null; created_at: string
};

export default function ProfilePage() {
    const { user, isAuthenticated, isHydrated } = useAuthStore();
    const router = useRouter();
    const [editing, setEditing] = useState<"email" | "phone" | "password" | "delete" | null>(null);

    useEffect(() => {
        if (isHydrated && !isAuthenticated) router.replace("/login");
    }, [isHydrated, isAuthenticated, router]);

    // Datos del perfil desde la base (el store puede no tener nombre ni teléfono)
    const { data: profile, isLoading: profileLoading } = useQuery({
        queryKey: ["my-profile", user?.id],
        enabled: !!user?.id,
        queryFn: async () => {
            const { data, error } = await supabase
                .from("profiles")
                .select("first_name, last_name, email, dni, phone, avatar_url, created_at")
                .eq("id", user!.id)
                .single();
            if (error) throw toAppError(error);
            return data as Profile;
        },
    });

    // Cuenta de Supabase Auth: email actual y, si hay un cambio sin confirmar, el nuevo
    const { data: authUser } = useQuery({
        queryKey: ["my-auth-user", user?.id],
        enabled: !!user?.id,
        queryFn: async () => {
            const { data, error } = await supabase.auth.getUser();
            if (error) throw toAppError(error);
            return { email: data.user?.email ?? "", newEmail: data.user?.new_email ?? null };
        },
    });
    const { data: stats } = useMyBookingStats();

    if (!isHydrated) return <div className="flex min-h-screen items-center justify-center"><Spinner size="lg" /></div>;
    if (!isAuthenticated) return null;

    const currentEmail = authUser?.email || profile?.email || user?.email || "";
    const fullName = profile ? `${profile.first_name} ${profile.last_name}`.trim() : `${user?.firstName ?? ""} ${user?.lastName ?? ""}`.trim();
    const bookings = (stats?.total ?? 0) + (stats?.classes.total ?? 0);
    const fixWhatsapp = `https://wa.me/${WHATSAPP_TOPUP_NUMBER}?text=${encodeURIComponent(`Hola, quiero corregir mis datos personales (${fullName}).`)}`;

    return (
        <div className="flex min-h-screen flex-col">
            <Navbar />
            <main className="mx-auto w-full max-w-2xl flex-1 space-y-6 px-4 py-6 sm:px-6 sm:py-8">
                <h1 className="text-3xl font-bold">Mi Perfil</h1>

                {/* 1. Identidad */}
                <section aria-label="Tu identidad" className="flex items-center gap-4 sm:gap-5">
                    <AvatarPicker name={fullName} url={profile ? profile.avatar_url : user?.avatarUrl ?? null} disabled={!profile} />
                        <div className="min-w-0">
                            <p className="truncate text-xl font-bold leading-tight sm:text-2xl">{fullName || "—"}</p>
                            <div className="mt-2 flex flex-wrap gap-1.5">
                                {profile?.dni && (
                                    <Chip size="sm" variant="flat" classNames={{ content: "font-semibold" }}>
                                        DNI {formatDni(profile.dni)}
                                    </Chip>
                                )}
                                <Chip size="sm" variant="flat" classNames={{ content: "font-semibold" }}>
                                    {ROLE_LABEL[user?.role ?? "CLIENT"] ?? "Cliente"}
                                </Chip>
                            </div>
                            {profile && (
                                <p className="mt-2 text-sm text-default-500">
                                    Con SportBooking desde {formatDateShortAr(profile.created_at)}
                                    {stats ? ` · ${bookings} ${bookings === 1 ? "reserva" : "reservas"}` : ""}
                                </p>
                            )}
                        </div>
                </section>

                {profileLoading || !profile ? (
                    <div className="flex justify-center py-6"><Spinner /></div>
                ) : (
                    <>
                        {/* 2. Datos personales: fijos */}
                        <Section title="Datos personales"
                            badge={<Chip size="sm" variant="flat" startContent={<LockClosedIcon className="ml-1 h-3.5 w-3.5" aria-hidden="true" />}>Solo lectura</Chip>}>
                            <dl className="grid gap-5 sm:grid-cols-2">
                                <Fact label="Nombre completo" value={fullName} />
                                <Fact label="DNI" value={formatDni(profile.dni)} />
                            </dl>
                            <p className="mt-5 text-xs text-default-500">
                                ¿Hay un error? Lo corrige la administración:{" "}
                                <a href={fixWhatsapp} target="_blank" rel="noopener noreferrer" className="font-medium text-primary">escribinos por WhatsApp</a>.
                            </p>
                        </Section>

                        {/* 3. Contacto: cada dato con su "Cambiar" */}
                        <Section title="Contacto">
                            <ul className="divide-y divide-divider">
                                <ContactRow icon={<EnvelopeIcon className="h-5 w-5" />} label="Email" value={currentEmail}
                                    hint={authUser?.newEmail ? `Cambio pendiente a ${authUser.newEmail}: confirmalo con el link que te enviamos.` : undefined}
                                    onChange={() => setEditing("email")} />
                                <ContactRow icon={<PhoneIcon className="h-5 w-5" />} label="Teléfono" value={profile.phone ?? ""}
                                    onChange={() => setEditing("phone")} />
                            </ul>
                        </Section>

                        {/* 4. Seguridad */}
                        <Section title="Seguridad">
                            <div className="flex flex-wrap items-center justify-between gap-3">
                                <div className="flex items-center gap-3">
                                    <IconBox><ShieldCheckIcon className="h-5 w-5" /></IconBox>
                                    <div>
                                        <p className="text-xs text-default-500">Contraseña</p>
                                        <p className="text-base font-semibold tracking-widest">••••••••</p>
                                    </div>
                                </div>
                                <Button variant="bordered" onPress={() => setEditing("password")}>Cambiar contraseña</Button>
                            </div>
                        </Section>

                        {/* 5. Legal */}
                        <Section title="Legal">
                            <div className="flex flex-wrap items-center justify-between gap-3">
                                <div className="flex items-center gap-3">
                                    <IconBox><DocumentTextIcon className="h-5 w-5" /></IconBox>
                                    <div>
                                        <p className="text-base font-semibold">Términos y condiciones</p>
                                        <p className="text-xs text-default-500">Cómo funcionan las reservas, los créditos y el uso de la plataforma.</p>
                                    </div>
                                </div>
                                <Button as={Link} href="/terminos" variant="bordered">Leer</Button>
                            </div>
                        </Section>

                        {/* 6. Eliminar cuenta: al final, aparte y con poco peso */}
                        <Section title="Eliminar cuenta">
                            <div className="flex flex-wrap items-center justify-between gap-3">
                                <p className="min-w-[16rem] flex-1 text-sm text-default-500">
                                    Borra tus datos personales y cierra tu acceso. Es definitivo y no se puede deshacer.
                                </p>
                                <Button color="danger" variant="bordered" className="sm:ml-auto" startContent={<TrashIcon className="h-4 w-4" aria-hidden="true" />}
                                    onPress={() => setEditing("delete")}>
                                    Eliminar mi cuenta
                                </Button>
                            </div>
                        </Section>

                        <EmailModal isOpen={editing === "email"} current={currentEmail} onClose={() => setEditing(null)} />
                        <PhoneModal isOpen={editing === "phone"} current={profile.phone} onClose={() => setEditing(null)} />
                        <PasswordModal isOpen={editing === "password"} onClose={() => setEditing(null)} />
                        <DeleteAccountModal isOpen={editing === "delete"} onClose={() => setEditing(null)} />
                    </>
                )}
            </main>
        </div>
    );
}

function Section({ title, badge, children }: { title: string; badge?: React.ReactNode; children: React.ReactNode }) {
    return (
        <Card shadow="none" className="bg-content1">
            <CardBody className="gap-0 p-0">
                <div className="flex items-center justify-between gap-3 border-b border-divider px-5 py-4">
                    <h2 className="text-lg font-bold">{title}</h2>
                    {badge}
                </div>
                <div className="px-5 py-5">{children}</div>
            </CardBody>
        </Card>
    );
}

/** Dato fijo: etiqueta chica en mayúsculas y el valor fuerte. */
function Fact({ label, value }: { label: string; value?: string | null }) {
    return (
        <div className="min-w-0">
            <dt className="text-[11px] font-semibold uppercase tracking-wider text-default-500">{label}</dt>
            <dd className="mt-1 truncate text-base font-semibold text-foreground">
                {value?.trim() || <span className="font-normal text-default-400">Sin cargar</span>}
            </dd>
        </div>
    );
}

function IconBox({ children }: { children: React.ReactNode }) {
    return <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary" aria-hidden="true">{children}</span>;
}

function ContactRow({ icon, label, value, hint, onChange }: {
    icon: React.ReactNode; label: string; value: string; hint?: string; onChange: () => void
}) {
    return (
        <li className="flex flex-wrap items-center justify-between gap-3 py-4 first:pt-0 last:pb-0">
            <div className="flex min-w-0 items-center gap-3">
                <IconBox>{icon}</IconBox>
                <div className="min-w-0">
                    <p className="text-xs text-default-500">{label}</p>
                    <p className="truncate text-base font-semibold">{value || <span className="font-normal text-default-400">Sin cargar</span>}</p>
                    {hint && <p className="mt-0.5 text-xs text-warning">{hint}</p>}
                </div>
            </div>
            <Button variant="bordered" onPress={onChange} aria-label={`Cambiar ${label.toLowerCase()}`}>Cambiar</Button>
        </li>
    );
}

/** Cambiar email: Supabase manda un link y el email cambia recién al confirmarlo (trigger 040). */
function EmailModal({ isOpen, current, onClose }: { isOpen: boolean; current: string; onClose: () => void }) {
    const addToast = useToastStore((s) => s.addToast);
    const queryClient = useQueryClient();
    const [email, setEmail] = useState("");
    const [error, setError] = useState<string | null>(null);
    useEffect(() => { if (isOpen) { setEmail(current); setError(null); } }, [isOpen, current]);

    const save = useMutation({
        mutationFn: async (newEmail: string) => {
            const { error: e } = await supabase.auth.updateUser({ email: newEmail }, { emailRedirectTo: `${window.location.origin}/profile` });
            if (e) throw toAppError(e);
            return newEmail;
        },
        onSuccess: (sentTo) => {
            void queryClient.invalidateQueries({ queryKey: ["my-auth-user"] });
            addToast(`Te enviamos un link a ${sentTo} para confirmar el cambio de email`, "info");
            onClose();
        },
        onError: (e: Error) => setError(e.message),
    });

    const submit = () => {
        const parsed = z.string().trim().email("Ingresá un email válido").max(254).safeParse(email);
        if (!parsed.success) { setError(parsed.error.issues[0]?.message ?? "Email inválido"); return; }
        const next = parsed.data.toLowerCase();
        if (next === current.toLowerCase()) { setError("Es el mismo email que ya tenés"); return; }
        save.mutate(next);
    };

    return (
        <Modal isOpen={isOpen} onClose={() => !save.isPending && onClose()} placement="center">
            <ModalContent>
                <ModalHeader>Cambiar email</ModalHeader>
                <ModalBody className="gap-3">
                    <Input label="Email nuevo" type="email" autoComplete="email" variant="bordered" autoFocus
                        value={email} onValueChange={(v) => { setEmail(v); setError(null); }}
                        isInvalid={!!error} errorMessage={error ?? undefined}
                        startContent={<EnvelopeIcon className="h-4 w-4 text-default-400" />} />
                    <p className="text-xs text-default-500">Te vamos a enviar un link a ese email. El cambio se aplica cuando lo confirmes.</p>
                </ModalBody>
                <ModalFooter>
                    <Button variant="light" onPress={onClose} isDisabled={save.isPending}>Cancelar</Button>
                    <Button color="primary" onPress={submit} isLoading={save.isPending}>Enviar link</Button>
                </ModalFooter>
            </ModalContent>
        </Modal>
    );
}

/** Cambiar teléfono: formato "+<código> <número>" (PhoneInput valida país y largo). */
function PhoneModal({ isOpen, current, onClose }: { isOpen: boolean; current: string | null; onClose: () => void }) {
    const { user, _updateUser: updateUser } = useAuthStore();
    const addToast = useToastStore((s) => s.addToast);
    const queryClient = useQueryClient();
    const [countryCode, setCountryCode] = useState(DEFAULT_COUNTRY);
    const [phone, setPhone] = useState("");
    const [error, setError] = useState<string | null>(null);
    useEffect(() => {
        if (!isOpen) return;
        const parsed = splitPhone(current);
        setCountryCode(parsed.code); setPhone(parsed.local); setError(null);
    }, [isOpen, current]);

    const save = useMutation({
        mutationFn: async (newPhone: string | null) => {
            const { data, error: e } = await supabase.from("profiles").update({ phone: newPhone }).eq("id", user!.id).select("phone").single();
            if (e) throw toAppError(e);
            return data.phone as string | null;
        },
        onSuccess: (saved) => {
            updateUser({ phone: saved ?? undefined } as Partial<UserType>);
            void queryClient.invalidateQueries({ queryKey: ["my-profile"] });
            addToast("Teléfono actualizado");
            onClose();
        },
        onError: (e: Error) => setError(e.message),
    });

    const submit = () => {
        const full = phone.trim() ? `${countryCode} ${phone.trim()}` : null;
        if (full === (current ?? null)) { onClose(); return; }
        const err = full ? validatePhoneNumber(phone.trim(), countryCode) : null;
        if (err) { setError(err); return; }
        save.mutate(full);
    };

    return (
        <Modal isOpen={isOpen} onClose={() => !save.isPending && onClose()} placement="center">
            <ModalContent>
                <ModalHeader>Cambiar teléfono</ModalHeader>
                <ModalBody>
                    <PhoneInput value={phone} onChange={(v) => { setPhone(v); setError(null); }} countryCode={countryCode}
                        onCountryCodeChange={setCountryCode} error={error} onError={setError} />
                </ModalBody>
                <ModalFooter>
                    <Button variant="light" onPress={onClose} isDisabled={save.isPending}>Cancelar</Button>
                    <Button color="primary" onPress={submit} isLoading={save.isPending}>Guardar</Button>
                </ModalFooter>
            </ModalContent>
        </Modal>
    );
}

/** Cambiar contraseña. Supabase Auth no pide la actual: el usuario ya está con sesión. */
function PasswordModal({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
    const [newPassword, setNewPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [showNew, setShowNew] = useState(false);
    const addToast = useToastStore((s) => s.addToast);
    useEffect(() => { if (isOpen) { setNewPassword(""); setConfirmPassword(""); setShowNew(false); } }, [isOpen]);

    const mutation = useMutation({
        mutationFn: async (password: string) => {
            const { error } = await supabase.auth.updateUser({ password });
            if (error) throw toAppError(error);
        },
        onSuccess: () => { addToast("Contraseña actualizada correctamente"); onClose(); },
    });

    const passwordsMatch = !!newPassword && !!confirmPassword && newPassword === confirmPassword;
    const canSubmit = newPassword.length >= 8 && passwordsMatch;

    return (
        <Modal isOpen={isOpen} onClose={() => !mutation.isPending && onClose()} placement="center">
            <ModalContent>
                <ModalHeader>Cambiar contraseña</ModalHeader>
                <ModalBody className="gap-4">
                    <Input label="Nueva contraseña" type={showNew ? "text" : "password"} variant="bordered" autoFocus
                        value={newPassword} onValueChange={setNewPassword} description="Mínimo 8 caracteres"
                        startContent={<LockClosedIcon className="h-4 w-4 text-default-400" />}
                        endContent={
                            <button type="button" onClick={() => setShowNew(!showNew)} className="text-default-400 hover:text-default-600"
                                aria-label={showNew ? "Ocultar contraseña" : "Mostrar contraseña"}>
                                {showNew ? <EyeSlashIcon className="h-4 w-4" /> : <EyeIcon className="h-4 w-4" />}
                            </button>
                        } />
                    <Input label="Confirmar nueva contraseña" type="password" variant="bordered"
                        value={confirmPassword} onValueChange={setConfirmPassword} color={passwordsMatch ? "success" : undefined}
                        startContent={<LockClosedIcon className="h-4 w-4 text-default-400" />}
                        isInvalid={!!newPassword && !!confirmPassword && !passwordsMatch} errorMessage="Las contraseñas no coinciden" />
                    {mutation.isError && <p role="alert" className="text-sm text-danger">{mutation.error?.message || "No se pudo cambiar la contraseña"}</p>}
                </ModalBody>
                <ModalFooter>
                    <Button variant="light" onPress={onClose} isDisabled={mutation.isPending}>Cancelar</Button>
                    <Button color="primary" isDisabled={!canSubmit} isLoading={mutation.isPending} onPress={() => mutation.mutate(newPassword)}>
                        Cambiar contraseña
                    </Button>
                </ModalFooter>
            </ModalContent>
        </Modal>
    );
}

const AVATAR_TYPES = ["image/jpeg", "image/png", "image/webp"];
const AVATAR_MAX = 5 * 1024 * 1024;

/** Ruta dentro del bucket a partir de la URL pública ("…/public/avatars/<id>/123.jpg" -> "<id>/123.jpg"). */
function avatarPath(url: string | null): string | null {
    const i = url?.indexOf("/object/public/avatars/") ?? -1;
    return url && i >= 0 ? decodeURIComponent(url.slice(i + "/object/public/avatars/".length)) : null;
}

/**
 * Foto de perfil: se sube a avatars/<id del usuario>/ (la base solo acepta fotos de esa carpeta, migración 099)
 * y se guarda en profiles.avatar_url. La foto anterior se borra del bucket (si falla, no importa).
 */
function AvatarPicker({ name, url, disabled }: { name: string; url: string | null; disabled: boolean }) {
    const { user, _updateUser: updateUser } = useAuthStore();
    const addToast = useToastStore((s) => s.addToast);
    const queryClient = useQueryClient();
    const inputRef = useRef<HTMLInputElement>(null);

    const save = useMutation({
        mutationFn: async (file: File | null) => {
            if (!user?.id) throw new Error("No autenticado");
            let newUrl: string | null = null;
            if (file) {
                const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
                const path = `${user.id}/${Date.now()}.${ext}`;
                const { error: upErr } = await supabase.storage.from("avatars").upload(path, file, { contentType: file.type, upsert: false });
                if (upErr) throw toAppError(upErr, "No se pudo subir la foto");
                newUrl = supabase.storage.from("avatars").getPublicUrl(path).data.publicUrl;
            }
            const { error } = await supabase.from("profiles").update({ avatar_url: newUrl }).eq("id", user.id);
            if (error) {
                // No quedó guardada: se borra la foto recién subida para no dejar archivos sueltos
                const uploaded = avatarPath(newUrl);
                if (uploaded) void supabase.storage.from("avatars").remove([uploaded]);
                throw toAppError(error);
            }
            const old = avatarPath(url);
            if (old && old.startsWith(`${user.id}/`)) void supabase.storage.from("avatars").remove([old]);
            return newUrl;
        },
        onSuccess: (newUrl) => {
            updateUser({ avatarUrl: newUrl });
            void queryClient.invalidateQueries({ queryKey: ["my-profile"] });
            addToast(newUrl ? "Foto de perfil actualizada" : "Foto de perfil quitada");
        },
        onError: (e: Error) => addToast(e.message),
    });

    const pick = (file: File | undefined) => {
        if (inputRef.current) inputRef.current.value = "";   // permite volver a elegir el mismo archivo
        if (!file) return;
        if (!AVATAR_TYPES.includes(file.type)) { addToast("La foto tiene que ser JPG, PNG o WebP"); return; }
        if (file.size > AVATAR_MAX) { addToast("La foto pesa más de 5 MB"); return; }
        save.mutate(file);
    };

    return (
        <div className="flex shrink-0 flex-col items-center gap-1.5">
            <input ref={inputRef} type="file" accept={AVATAR_TYPES.join(",")} className="hidden"
                onChange={(e) => pick(e.target.files?.[0])} />
            <button type="button" onClick={() => inputRef.current?.click()} disabled={disabled || save.isPending}
                aria-label={url ? "Cambiar foto de perfil" : "Subir foto de perfil"}
                className="group relative rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-default">
                <Avatar src={url ?? undefined} name={name} className="h-16 w-16 text-xl font-bold sm:h-20 sm:w-20" />
                <span className="absolute bottom-0 right-0 flex h-7 w-7 items-center justify-center rounded-full bg-primary text-white ring-2 ring-background"
                    aria-hidden="true">
                    {save.isPending ? <Spinner size="sm" color="white" /> : <CameraIcon className="h-4 w-4" />}
                </span>
            </button>
            {url && !save.isPending && (
                <button type="button" onClick={() => save.mutate(null)} disabled={disabled}
                    className="text-xs text-default-500 hover:text-danger">Quitar foto</button>
            )}
        </div>
    );
}
