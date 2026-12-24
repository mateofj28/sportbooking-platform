"use client";

// Escuelas de fútbol (vista de cliente, Req. 14.1): solo publicadas. Búsqueda por nombre o lugar.
import { Avatar, Card, CardBody, Chip, Input, Pagination, Spinner } from "@heroui/react";
import Link from "next/link";
import { useState } from "react";
import { CalendarDaysIcon, ChevronRightIcon, FlagIcon, MagnifyingGlassIcon, MapPinIcon, UserPlusIcon } from "@heroicons/react/24/outline";
import { Navbar } from "@/components/layout/navbar";
import { Credits } from "@/components/trainer/credits";
import { ApplyBanner } from "@/components/school/apply-banner";
import { useMyStudents, useSearchSchools } from "@/hooks/use-schools";
import { useAuthStore } from "@/stores/auth-store";
import { OPEN_ENROLLMENT } from "@/lib/schools";
import type { MyStudent } from "@/hooks/use-schools";
import { daysLabel } from "@/lib/trainers";

const PAGE_SIZE = 12;

export default function SchoolsPage() {
    const [search, setSearch] = useState("");
    const [page, setPage] = useState(1);
    const { data, isLoading, isFetching } = useSearchSchools(search.trim(), page, PAGE_SIZE);
    // Hijos del usuario (si tiene sesión) que todavía no están en ninguna escuela: se muestran una sola vez, al costado
    const { data: students, isLoading: loadingStudents } = useMyStudents();
    // Hasta saber si hay hijos sin escuela no se dibuja la lista: si no, las tarjetas se ven anchas y después se achican
    const isHydrated = useAuthStore((x) => x.isHydrated);
    const waiting = isLoading || !isHydrated || loadingStudents;
    const missing = (students ?? []).filter((c) => !c.enrollments.some((e) => OPEN_ENROLLMENT.includes(e.status)));
    const totalPages = Math.max(1, Math.ceil((data?.total ?? 0) / PAGE_SIZE));

    return (
        <div className="flex min-h-screen flex-col">
            <Navbar />
            <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
                <h1 className="text-3xl font-bold">Escuelas de fútbol</h1>
                <p className="mt-2 text-default-500">Encontrá una escuelita para tu hijo: divisiones, horarios, lugar y cuota.</p>
                <ApplyBanner className="mt-4 rounded-xl border border-divider bg-content1 p-4" />
                <Input aria-label="Buscar escuela" placeholder="Buscar por nombre o lugar" variant="bordered" className="mt-6 max-w-md"
                    startContent={<MagnifyingGlassIcon className="h-4 w-4 text-default-400" />} value={search} isClearable
                    onValueChange={(v) => { setSearch(v); setPage(1); }} onClear={() => { setSearch(""); setPage(1); }} />

                <div className={`mt-6 grid gap-6 ${!waiting && missing.length > 0 ? "lg:grid-cols-[minmax(0,1fr)_280px] lg:items-start" : ""}`}>
                    {!waiting && missing.length > 0 && <MissingChildren students={missing} />}
                    <div className="min-w-0">
                    {waiting ? (
                        <div className="flex justify-center py-12"><Spinner size="lg" /></div>
                    ) : (data?.items.length ?? 0) === 0 ? (
                        <div className="py-12 text-center">
                            <FlagIcon className="mx-auto h-12 w-12 text-default-300" aria-hidden="true" />
                            <p className="mt-4 text-lg text-default-500">{search.trim() ? "Ninguna escuela coincide con la búsqueda" : "Todavía no hay escuelas disponibles"}</p>
                        </div>
                    ) : (
                                    <div className={`grid grid-cols-1 gap-4 sm:grid-cols-[repeat(auto-fit,minmax(360px,1fr))] ${isFetching ? "opacity-70" : ""}`}>
                            {data!.items.map((s) => (

                                <Card key={s.schoolId} as={Link} href={`/escuelas/${s.schoolId}`} shadow="none" className="h-full bg-content1">
                                    <CardBody className="flex h-full flex-col gap-0 p-5">
                                        <div className="flex items-start gap-3">
                                            <Avatar size="lg" radius="lg" className="shrink-0" src={s.logoUrl ?? undefined} name={s.name} />
                                            <div className="min-w-0 flex-1 pt-0.5">
                                                <p className="line-clamp-2 text-base font-semibold leading-tight">{s.name}</p>
                                                <div className="mt-1.5 flex flex-wrap gap-1">
                                                    <Chip size="sm" variant="flat" color="primary" classNames={{ content: "font-medium" }}>{s.sportName}</Chip>
                                                    <Chip size="sm" variant="flat">{s.divisions} {s.divisions === 1 ? "división" : "divisiones"}</Chip>
                                                </div>
                                            </div>
                                        </div>
                                        <p className="mt-4 line-clamp-2 min-h-[2.5rem] flex-1 text-sm leading-5 text-default-500">{s.description}</p>
                                        <ul className="mt-3 space-y-1 text-xs text-default-500">
                                            {s.locations.length > 0 && (
                                                <li className="flex items-start gap-1.5"><MapPinIcon className="mt-px h-4 w-4 shrink-0" aria-hidden="true" />
                                                    <span className="line-clamp-1">{s.locations.join(" · ")}</span></li>
                                            )}
                                            {s.days.length > 0 && (
                                                <li className="flex items-center gap-1.5"><CalendarDaysIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
                                                    <span className="first-letter:uppercase">{daysLabel(s.days)}</span></li>
                                            )}
                                        </ul>
                                        <div className="mt-4 flex items-end justify-between gap-3 border-t border-divider pt-4">
                                            {s.minFee != null ? (
                                                <div>
                                                    <p className="text-xs text-default-500">Cuota desde</p>
                                                    <p className="whitespace-nowrap leading-tight"><Credits amount={s.minFee} className="text-lg font-semibold" /><span className="text-xs text-default-500"> / mes</span></p>
                                                </div>
                                            ) : <span />}
                                            <span className="flex shrink-0 items-center gap-1 whitespace-nowrap text-sm font-medium text-primary">Ver escuela <ChevronRightIcon className="h-4 w-4" aria-hidden="true" /></span>
                                        </div>
                                    </CardBody>
                                </Card>
                            ))}
                        </div>
                        )}
                        {totalPages > 1 && (
                            <div className="mt-8 flex justify-center">
                                <Pagination total={totalPages} page={page} onChange={setPage} showControls />
                            </div>
                        )}
                    </div>
                </div>
            </main>
        </div>
    );
}

/** Hijos que todavía no están en ninguna escuela (sin postulación vigente ni inscripción). Una sola vez, al costado. */
function MissingChildren({ students }: { students: MyStudent[] }) {
    return (
        <aside aria-labelledby="sin-escuela" className="lg:sticky lg:top-20 lg:order-2">
            <Card shadow="none" className="bg-content1">
                <CardBody className="gap-3 p-4">
                    <div className="flex items-center gap-2">
                        <UserPlusIcon className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
                        <h2 id="sin-escuela" className="text-base font-semibold">Tus hijos sin escuela</h2>
                    </div>
                    <ul className="space-y-2">
                        {students.map((c) => (
                            <li key={c.studentId} className="flex items-center gap-2">
                                <Avatar size="sm" name={`${c.firstName} ${c.lastName}`} className="shrink-0" />
                                <span className="min-w-0">
                                    <span className="block truncate text-sm">{c.firstName} {c.lastName}</span>
                                    <span className="block text-xs text-default-500">{c.age} años</span>
                                </span>
                            </li>
                        ))}
                    </ul>
                    <p className="text-xs text-default-500">Elegí una escuela y tocá <strong>Postular</strong> en la división que le corresponda.</p>
                    <Link href="/mis-alumnos" className="text-sm font-medium text-primary">Ver mis hijos</Link>
                </CardBody>
            </Card>
        </aside>
    );
}
