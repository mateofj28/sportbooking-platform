"use client";

// Perfil público de una escuela de fútbol (Req. 14.1): divisiones con horarios, lugar (modal del
// complejo si es uno registrado), cuota y profesores. La postulación llega en la Etapa 2.
import { Avatar, Button, Card, CardBody, Chip, Spinner, useDisclosure } from "@heroui/react";
import { ApplyModal } from "@/components/school/apply-modal";
import { useAuthStore } from "@/stores/auth-store";
import Link from "next/link";
import { use, useState } from "react";
import { ChatBubbleLeftRightIcon, ChevronLeftIcon, ClockIcon, MapPinIcon, UsersIcon } from "@heroicons/react/24/outline";
import { Navbar } from "@/components/layout/navbar";
import { VenueProfileModal } from "@/components/shared/venue-profile-modal";
import { Credits } from "@/components/trainer/credits";
import { useMyStudents, usePublicSchool } from "@/hooks/use-schools";
import { agesLabel, childrenMissingIn, scheduleLabel } from "@/lib/schools";
import { whatsappUrl } from "@/lib/whatsapp";

function Shell({ children }: { children: React.ReactNode }) {
    return (
        <div className="flex min-h-screen flex-col">
            <Navbar />
            <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8">{children}</main>
        </div>
    );
}

export default function SchoolProfilePage({ params }: { params: Promise<{ id: string }> }) {
    const { id } = use(params);
    const { data: s, isLoading, error } = usePublicSchool(id);
    const [venueId, setVenueId] = useState<string | null>(null);
    const isAuthenticated = useAuthStore((x) => x.isAuthenticated);
    const applyModal = useDisclosure();
    const [applyDivision, setApplyDivision] = useState<string | null>(null);
    const [applyStudent, setApplyStudent] = useState<string | null>(null);
    const openApply = (divisionId: string | null, studentId: string | null = null) => {
        setApplyDivision(divisionId); setApplyStudent(studentId); applyModal.onOpen();
    };
    // Hijos que todavía no están en esta escuela (los que faltan)
    const { data: students } = useMyStudents();
    const missing = childrenMissingIn(students, id);

    if (isLoading) return <Shell><div className="flex justify-center py-12"><Spinner size="lg" /></div></Shell>;
    if (error || !s) {
        return (
            <Shell>
                <p className="text-default-500">Esta escuela no está disponible.</p>
                <Button as={Link} href="/escuelas" variant="bordered" className="mt-4">Ver escuelas</Button>
            </Shell>
        );
    }
    const contact = whatsappUrl(s.phone, `Hola, quiero consultar por ${s.name}`);
    const minFee = s.divisions.length ? Math.min(...s.divisions.map((d) => d.finalFee)) : null;

    return (
        <Shell>
            <Button as={Link} href="/escuelas" variant="light" size="sm" startContent={<ChevronLeftIcon className="h-4 w-4" />}>Escuelas</Button>

            {/* 1. Encabezado: quién es y los datos clave */}
            <Card shadow="none" className="mt-3 bg-content1">
                <CardBody className="gap-5 p-5 sm:flex-row sm:items-center sm:gap-6 sm:p-6">
                    <Avatar src={s.logoUrl ?? undefined} name={s.name} radius="lg" className="h-20 w-20 shrink-0 text-xl" />
                    <div className="min-w-0 flex-1">
                        <h1 className="text-2xl font-bold leading-tight">{s.name}</h1>
                        <div className="mt-2 flex flex-wrap gap-1">
                            <Chip size="sm" variant="flat" color="primary" classNames={{ content: "font-medium" }}>{s.sportName}</Chip>
                            <Chip size="sm" variant="flat">{s.divisions.length} {s.divisions.length === 1 ? "división" : "divisiones"}</Chip>
                            {s.status !== "PUBLISHED" && <Chip size="sm" variant="flat" color="warning">Vista previa (no publicada)</Chip>}
                        </div>
                        {s.description && <p className="mt-3 text-default-500">{s.description}</p>}
                    </div>
                    {minFee != null && (
                        <div className="border-t border-divider pt-4 sm:border-l sm:border-t-0 sm:pl-6 sm:pt-0 sm:text-right">
                            <p className="text-xs text-default-500">Cuota desde</p>
                            <p className="leading-tight"><Credits amount={minFee} className="text-2xl font-semibold" /></p>
                            <p className="text-xs text-default-500">por mes</p>
                        </div>
                    )}
                </CardBody>
            </Card>

            <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
                {/* 2. Información */}
                <div className="min-w-0 space-y-8">
                    <section aria-labelledby="divisiones">
                        <h2 id="divisiones" className="text-lg font-semibold">Divisiones</h2>
                        <ul className="mt-3 space-y-3">
                            {s.divisions.map((d) => (
                                <li key={d.id}>
                                    <Card shadow="none" className="bg-content1">
                                        <CardBody className="gap-4 p-4 sm:flex-row sm:items-start sm:justify-between">
                                            <div className="min-w-0 space-y-2">
                                                <div>
                                                    <p className="text-base font-semibold leading-tight">{d.name}</p>
                                                    {agesLabel(d.ageFrom, d.ageTo) && <p className="text-xs font-medium uppercase tracking-wide text-primary">{agesLabel(d.ageFrom, d.ageTo)}</p>}
                                                </div>

                                                <ul className="space-y-1 text-sm text-default-500">
                                                    <li className="flex items-start gap-1.5">
                                                        <MapPinIcon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                                                        {d.venueId ? (
                                                            <button type="button" onClick={() => setVenueId(d.venueId)} aria-label={`Ver el complejo: ${d.location}`}
                                                                className="min-w-0 break-words text-left text-primary underline-offset-2 hover:underline">{d.location}</button>
                                                        ) : <span className="min-w-0 break-words">{d.location}</span>}
                                                    </li>
                                                    {d.schedules.length > 0 && (
                                                        <li className="flex items-start gap-1.5">
                                                            <ClockIcon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                                                            <span>{d.schedules.map(scheduleLabel).join(" · ")}</span>
                                                        </li>
                                                    )}
                                                    <li className="flex items-center gap-1.5"><UsersIcon className="h-4 w-4 shrink-0" aria-hidden="true" />Cupo de {d.capacity} alumnos</li>
                                                </ul>
                                                {d.teachers.length > 0 && <p className="text-xs text-default-500">Profes: {d.teachers.join(", ")}</p>}
                                            </div>
                                            <div className="shrink-0 space-y-2 border-t border-divider pt-3 sm:border-0 sm:pt-0 sm:text-right">
                                                <div>
                                                    <p className="text-xs text-default-500">Cuota mensual</p>
                                                    <p><Credits amount={d.finalFee} className="text-lg font-semibold" /></p>
                                                    <p className={`text-xs ${d.spotsLeft > 0 ? "text-success" : "text-warning"}`}>
                                                        {d.spotsLeft > 0 ? `${d.spotsLeft} ${d.spotsLeft === 1 ? "lugar libre" : "lugares libres"}` : "Llena · lista de espera"}
                                                    </p>
                                                </div>
                                                {isAuthenticated && s.status === "PUBLISHED" && (
                                                    <Button size="sm" variant="flat" color="primary" onPress={() => openApply(d.id)}>Postular</Button>
                                                )}
                                            </div>
                                        </CardBody>
                                    </Card>
                                </li>
                            ))}
                        </ul>
                    </section>

                    {s.teachers.length > 0 && (
                        <section aria-labelledby="profes">
                            <h2 id="profes" className="text-lg font-semibold">Profesores</h2>
                            <ul className="mt-3 grid gap-3 sm:grid-cols-2">
                                {s.teachers.map((t) => (
                                    <li key={t.id} className="flex items-center gap-3 rounded-xl border border-divider p-3">
                                        <Avatar src={t.photoUrl ?? undefined} name={`${t.firstName} ${t.lastName}`} />
                                        <div className="min-w-0">
                                            <p className="truncate font-medium">{t.firstName} {t.lastName}</p>
                                            {t.divisions.length > 0 && <p className="truncate text-xs text-default-500">{t.divisions.join(", ")}</p>}
                                        </div>
                                    </li>
                                ))}
                            </ul>
                        </section>
                    )}
                </div>

                {/* 3. Acción: inscripción (Etapa 2) y contacto */}
                <aside aria-labelledby="inscripcion" className="lg:sticky lg:top-20">
                    <Card shadow="none" className="bg-content1">
                        <CardBody className="gap-3 p-5">
                            <h2 id="inscripcion" className="text-lg font-semibold">Inscripción</h2>
                            <p className="text-sm text-default-500">
                                Postulá a tu hijo: se retiene la primera cuota y la escuela lo aprueba. Si no lo aprueban, te devolvemos todo.
                            </p>
                            {isAuthenticated && s.status === "PUBLISHED" && missing.length > 0 && (
                                <div className="space-y-2 rounded-xl border border-divider p-3">
                                    <p className="text-sm font-medium">Tus hijos sin postular a esta escuela</p>
                                    <ul className="space-y-2">
                                        {missing.map((c) => (
                                            <li key={c.studentId} className="flex items-center justify-between gap-2">
                                                <span className="flex min-w-0 items-center gap-2">
                                                    <Avatar size="sm" name={`${c.firstName} ${c.lastName}`} className="shrink-0" />
                                                    <span className="min-w-0">
                                                        <span className="block truncate text-sm">{c.firstName} {c.lastName}</span>
                                                        <span className="block text-xs text-default-500">{c.age} años</span>
                                                    </span>
                                                </span>
                                                <Button size="sm" variant="flat" color="primary" className="shrink-0" onPress={() => openApply(null, c.studentId)}>Postular</Button>
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            )}
                            {s.status === "PUBLISHED" && s.divisions.length > 0 && (
                                isAuthenticated
                                    ? <Button color={missing.length > 0 ? "default" : "primary"} variant={missing.length > 0 ? "bordered" : "solid"}
                                        className="w-full sm:w-full" onPress={() => openApply(null)}>
                                        {missing.length > 0 ? "Agregar otro hijo y postularlo" : "Postular a mi hijo"}
                                    </Button>
                                    : <Button as={Link} href="/login" color="primary" className="w-full sm:w-full">Iniciá sesión para postular</Button>
                            )}
                            {contact && (
                                <Button as="a" href={contact} target="_blank" rel="noopener noreferrer" variant="bordered" className="w-full sm:w-full"
                                    startContent={<ChatBubbleLeftRightIcon className="h-4 w-4" aria-hidden="true" />}>
                                    Consultar por WhatsApp
                                </Button>
                            )}
                        </CardBody>
                    </Card>
                </aside>
            </div>
            <VenueProfileModal venueId={venueId} onClose={() => setVenueId(null)} />
            {isAuthenticated && <ApplyModal school={s} divisionId={applyDivision} initialStudentId={applyStudent} isOpen={applyModal.isOpen} onClose={applyModal.onClose} />}
        </Shell>
    );
}
