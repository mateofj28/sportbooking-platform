"use client";

// Entrenadores (vista de cliente, Req. 5): solo publicados, con filtros resueltos en la base.
import { Avatar, Button, Card, CardBody, Chip, Pagination, Spinner } from "@heroui/react";
import { Select, SelectItem } from "@heroui/select";
import Link from "next/link";
import { useState } from "react";
import { AcademicCapIcon, CalendarDaysIcon, ChevronDownIcon, ChevronRightIcon, MapPinIcon, UsersIcon } from "@heroicons/react/24/outline";
import { Navbar } from "@/components/layout/navbar";
import { LocationChooserModal } from "@/components/shared/location-chooser-modal";
import { locateLocality, type LocalityInfo } from "@/lib/geo/locality-locator";
import { provinceName } from "@/lib/ar-provinces";
import { useToastStore } from "@/stores/toast-store";
import { Credits } from "@/components/trainer/credits";
import { useSearchTrainers, type TrainerSearch } from "@/hooks/use-classes";
import { useSportCategories, useSports } from "@/hooks/use-sports";
import { AUDIENCE_OPTIONS, daysLabel, studentsLabel, WEEKDAYS, type SlotAudience } from "@/lib/trainers";

const PAGE_SIZE = 12;
const EMPTY: TrainerSearch = { sportId: null, dayOfWeek: null, localityCode: null, audience: null, categoryId: null };

export default function TrainersPage() {
    const [filters, setFilters] = useState<TrainerSearch>(EMPTY);
    const [page, setPage] = useState(1);
    const { data, isLoading, isFetching } = useSearchTrainers(filters, page, PAGE_SIZE);
    const { data: sports } = useSports();
    const classSports = (sports ?? []).filter((s) => s.classesEnabled);
    // Categorías del deporte elegido (migración 102): el filtro aparece solo si ese deporte tiene
    const { data: categories } = useSportCategories();
    const sportCategories = (categories ?? []).filter((c) => c.sportId === filters.sportId);

    const set = (patch: Partial<TrainerSearch>) => { setFilters((f) => ({ ...f, ...patch })); setPage(1); };
    // Localidad elegido ("¿Dónde querés entrenar?"), con el nombre para mostrarlo
    const [place, setPlace] = useState<LocalityInfo | null>(null);
    const choosePlace = (l: LocalityInfo | null) => { setPlace(l); set({ localityCode: l?.code ?? null }); };
    const hasFilters = JSON.stringify(filters) !== JSON.stringify(EMPTY);
    const totalPages = Math.max(1, Math.ceil((data?.total ?? 0) / PAGE_SIZE));

    return (
        <div className="flex min-h-screen flex-col">
            <Navbar />
            <main className="mx-auto w-full max-w-5xl flex-1 px-6 py-8">
                <h1 className="text-3xl font-bold">Entrenadores</h1>
                <p className="mt-2 text-default-500">Reservá una clase con un entrenador y pagala con tus créditos.</p>

                <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3" role="group" aria-label="Filtros">
                    <Select label="Deporte" size="sm" variant="bordered" disallowEmptySelection
                        selectedKeys={[filters.sportId ?? "ALL"]}
                        onSelectionChange={(k: any) => { const v = String(Array.from(k)[0]); set({ sportId: v === "ALL" ? null : v, categoryId: null }); }}>
                        {[{ id: "ALL", name: "Todos los deportes" }, ...classSports].map((s) => <SelectItem key={s.id}>{s.name}</SelectItem>)}
                    </Select>
                    <Select label="Día" size="sm" variant="bordered" disallowEmptySelection
                        selectedKeys={[filters.dayOfWeek == null ? "ALL" : String(filters.dayOfWeek)]}
                        onSelectionChange={(k: any) => { const v = String(Array.from(k)[0]); set({ dayOfWeek: v === "ALL" ? null : Number(v) }); }}>
                        {[{ key: "ALL", label: "Todos los días" }, ...WEEKDAYS.map((d, i) => ({ key: String(i), label: d }))]
                            .map((d) => <SelectItem key={d.key}>{d.label}</SelectItem>)}
                    </Select>
                    <PlaceFilter place={place} onChange={choosePlace} />
                    <Select label="Para" size="sm" variant="bordered" disallowEmptySelection
                        selectedKeys={[filters.audience ?? "ALL"]}
                        onSelectionChange={(k: any) => { const v = String(Array.from(k)[0]); set({ audience: v === "ALL" ? null : v as SlotAudience }); }}
                        description={filters.audience && filters.audience !== "MIXED" ? "Incluye las clases mixtas" : undefined}>
                        {[{ key: "ALL", label: "Todos" }, ...AUDIENCE_OPTIONS].map((o) => <SelectItem key={o.key}>{o.label}</SelectItem>)}
                    </Select>
                    {sportCategories.length > 0 && (
                        <Select label="Categoría" size="sm" variant="bordered" disallowEmptySelection
                            selectedKeys={[filters.categoryId ?? "ALL"]}
                            onSelectionChange={(k: any) => { const v = String(Array.from(k)[0]); set({ categoryId: v === "ALL" ? null : v }); }}>
                            {[{ id: "ALL", name: "Todas las categorías" }, ...sportCategories].map((c) => <SelectItem key={c.id}>{c.name}</SelectItem>)}
                        </Select>
                    )}
                </div>
                {hasFilters && (
                    <Button size="sm" variant="light" className="mt-2" onPress={() => { setFilters(EMPTY); setPlace(null); setPage(1); }}>
                        Quitar filtros
                    </Button>
                )}

                <div className="mt-6">
                    {isLoading ? (
                        <div className="flex justify-center py-12"><Spinner size="lg" /></div>
                    ) : (data?.items.length ?? 0) === 0 ? (
                        <div className="py-12 text-center">
                            <AcademicCapIcon className="mx-auto h-12 w-12 text-default-300" />
                            <p className="mt-4 text-lg text-default-500">
                                    {place ? `No hay entrenadores con clases en complejos de ${place.name}${filters.sportId || filters.dayOfWeek != null ? " con esos filtros" : ""}`
                                        : hasFilters ? "No hay entrenadores con esos filtros" : "Todavía no hay entrenadores disponibles"}
                            </p>
                        </div>
                    ) : (
                        <div className={`grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 ${isFetching ? "opacity-70" : ""}`}>
                            {data!.items.map((t) => (
                                <Card key={t.trainerId} as={Link} href={`/entrenadores/${t.trainerId}`} shadow="none"
                                    className="h-full bg-content1">
                                    <CardBody className="flex h-full flex-col gap-0 p-5">
                                        {/* 1. Quién es y qué enseña */}
                                        <div className="flex items-start gap-3">
                                            <Avatar size="lg" className="flex-shrink-0" src={t.avatarUrl ?? undefined} name={`${t.firstName} ${t.lastName}`} />
                                            <div className="min-w-0 flex-1 pt-0.5">
                                                <p className="truncate text-base font-semibold leading-tight">{t.firstName} {t.lastName}</p>
                                                <div className="mt-1.5 flex flex-wrap gap-1">
                                                    {t.sports.map((s) => (
                                                        <Chip key={s} size="sm" variant="flat" color="primary" classNames={{ content: "font-medium" }}>{s}</Chip>
                                                    ))}
                                                </div>
                                            </div>
                                        </div>

                                        {/* 2. Presentación: ocupa el espacio libre para que todas las tarjetas alineen el pie */}
                                        <p className="mt-4 line-clamp-2 min-h-[2.5rem] flex-1 text-sm leading-5 text-default-500">
                                            {t.bio}
                                        </p>

                                        {/* 3. Datos de apoyo, mismo peso visual */}
                                        <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-default-500">
                                            <li className="flex items-center gap-1.5">
                                                <CalendarDaysIcon className="h-4 w-4" aria-hidden="true" />
                                                <span className="first-letter:uppercase">{daysLabel(t.days)}</span>
                                            </li>
                                            <li className="flex items-center gap-1.5">
                                                <UsersIcon className="h-4 w-4" aria-hidden="true" />
                                                {studentsLabel(t.students ?? 0)}
                                            </li>
                                        </ul>

                                        {/* 4. Precio y acción */}
                                        <div className="mt-4 flex items-end justify-between gap-3 border-t border-divider pt-4">
                                            <div>
                                                <p className="text-xs text-default-500">Desde</p>
                                                <p className="leading-tight">
                                                    <Credits amount={t.minPrice} className="text-lg font-semibold" />
                                                    <span className="text-xs text-default-500"> / hora</span>
                                                </p>
                                            </div>
                                            <span className="flex items-center gap-1 text-sm font-medium text-primary">
                                                Ver perfil <ChevronRightIcon className="h-4 w-4" aria-hidden="true" />
                                            </span>
                                        </div>
                                    </CardBody>
                                </Card>
                            ))}
                        </div>
                    )}
                </div>

                {totalPages > 1 && (
                    <div className="mt-6 flex justify-center">
                        <Pagination size="sm" showControls total={totalPages} page={page} onChange={setPage} />
                    </div>
                )}
            </main>
        </div>
    );
}

/**
 * "¿Dónde querés entrenar?": localidad donde están las franjas (complejos registrados).
 * Sugiere las localidades con complejos, busca cualquier otro y ofrece "Buscar cerca de mí" (GPS:
 * las coordenadas se convierten a localidad en el dispositivo y no se envían). No cambia el
 * localidad de las promociones de Inicio: es solo este filtro.
 */
function PlaceFilter({ place, onChange }: { place: LocalityInfo | null; onChange: (l: LocalityInfo | null) => void }) {
    const addToast = useToastStore((s) => s.addToast);
    const [open, setOpen] = useState(false);
    const [locating, setLocating] = useState(false);
    const hasGps = typeof navigator !== "undefined" && "geolocation" in navigator;

    const locateMe = () => {
        setOpen(false);
        setLocating(true);
        navigator.geolocation.getCurrentPosition(
            async (pos) => {
                try {
                    const found = await locateLocality(pos.coords.latitude, pos.coords.longitude);
                    if (found.locality) onChange(found.locality);
                    else addToast(found.abroad
                        ? "Estás fuera de Argentina: elegí la localidad a mano"
                        : "No estás dentro de una localidad: elegí la localidad a mano");
                } catch {
                    addToast("No pudimos procesar tu ubicación. Elegí la localidad a mano.");
                } finally {
                    setLocating(false);
                }
            },
            (err) => {
                setLocating(false);
                addToast(err.code === 1
                    ? "La ubicación está bloqueada para este sitio. Elegí la localidad a mano."
                    : "No pudimos obtener tu ubicación. Elegí la localidad a mano.");
            },
            { enableHighAccuracy: true, timeout: 20_000, maximumAge: 5 * 60 * 1000 },
        );
    };

    return (
        <>
            <button type="button" onClick={() => setOpen(true)} disabled={locating} aria-haspopup="dialog"
                className="flex h-12 w-full items-center gap-2 rounded-medium border-2 border-default-200 px-3 text-left transition-colors hover:border-default-400 disabled:opacity-70">
                <MapPinIcon className="h-4 w-4 shrink-0 text-default-400" aria-hidden="true" />
                <span className="min-w-0 flex-1">
                    <span className="block text-tiny text-default-500">¿Dónde querés entrenar?</span>
                    <span className="block truncate text-small text-foreground">
                        {locating ? "Buscando tu ubicación…" : place ? `${place.name}, ${provinceName(place.province)}` : "Todos los lugares"}
                    </span>
                </span>
                <ChevronDownIcon className="h-4 w-4 shrink-0 text-default-400" aria-hidden="true" />
            </button>
            <LocationChooserModal
                isOpen={open}
                onClose={() => setOpen(false)}
                title="¿Dónde querés entrenar?"
                onChoose={(l) => onChange(l)}
                onLocateMe={hasGps ? locateMe : undefined}
                onChooseNone={() => onChange(null)}
                noneSelected={!place}
                noneLabel="Todos los lugares"
                noneHint="Entrenadores de cualquier localidad"
                currentCode={place?.code ?? null}
            />
        </>
    );
}
