"use client";

// Perfil de un entrenador y reserva de una clase (Req. 5.4, 6, 7).
// Horarios desde 24 h y hasta 30 días (hora AR); la base los calcula y vuelve a validar al reservar.
import {
    Avatar, Button, Card, CardBody, Checkbox, Chip, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader,
    Spinner, useDisclosure,
} from "@heroui/react";
import { Select, SelectItem } from "@heroui/select";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { use, useEffect, useMemo, useState } from "react";
import { CalendarDaysIcon, ChevronLeftIcon, ClockIcon, MapPinIcon, UsersIcon } from "@heroicons/react/24/outline";
import { Navbar } from "@/components/layout/navbar";
import { InsufficientBalance } from "@/components/shared/insufficient-balance";
import { Credits } from "@/components/trainer/credits";
import { useBookClass, useBookClassSeries, usePublicTrainer, useTrainerAvailability, useTrainerAvailableDays, type ClassOption, type ClassPayMode } from "@/hooks/use-classes";
import { RecurringPayModal } from "@/components/shared/recurring-pay-modal";
import { VenueProfileModal } from "@/components/shared/venue-profile-modal";
import { useMyBalance } from "@/hooks/use-wallet";
import { arHourOf, dayParts, formatDateAr, formatTimeAr } from "@/lib/datetime";
import { formatPoints } from "@/lib/points";
import { audienceLabel, categoriesLabel, daysLabel, durationLabel, durationsLabel, slotRangeLabel, studentsLabel, WEEKDAYS } from "@/lib/trainers";
import { useAuthStore } from "@/stores/auth-store";
import { useToastStore } from "@/stores/toast-store";

/** Se reserva hasta 30 días adelante (E12). */
const MAX_DAYS = 30;
/** Desde cuántas horas libres en el día se separan en Mañana / Tarde / Noche. */
const GROUP_HOURS_FROM = 7;
/** Día u hora elegidos: azul intenso también en modo oscuro (el primary oscuro es claro y el blanco se lee poco). */
const SELECTED = "border-primary bg-primary text-white dark:border-blue-600 dark:bg-blue-600";

export default function TrainerProfilePage({ params }: { params: Promise<{ id: string }> }) {
    const { id } = use(params);
    const router = useRouter();
    const { isAuthenticated } = useAuthStore();
    const addToast = useToastStore((s) => s.addToast);
    const { data: t, isLoading, error } = usePublicTrainer(id);
    const { data: balance = 0, isLoading: loadingBalance } = useMyBalance();
    const book = useBookClass();
    const confirm = useDisclosure();


    const [sportId, setSportId] = useState<string | null>(null);
    const [minutes, setMinutes] = useState<number | null>(null);
    const [date, setDate] = useState<string | null>(null);
    const [picked, setPicked] = useState<ClassOption | null>(null);
    // Clase fija: la misma clase todas las semanas (8 fechas, Req. 8)
    const [weekly, setWeekly] = useState(false);
    const series = useBookClassSeries();
    const seriesModal = useDisclosure();
    const [seriesError, setSeriesError] = useState<string | null>(null);
    // Perfil del complejo de una franja (si la franja está en un complejo registrado)
    const [venueId, setVenueId] = useState<string | null>(null);

    const sport = t?.sports.find((s) => s.id === sportId) ?? null;
    const durationOptions = (sport?.durations ?? []).slice().sort((a, b) => a - b);

    // Primer deporte y su duración más corta por defecto (visibles y editables)
    useEffect(() => {
        if (!t || sportId) return;
        const first = t.sports[0];
        if (first) { setSportId(first.id); setMinutes(Math.min(...first.durations)); }
    }, [t, sportId]);

    // Días con horarios libres (una sola consulta); el primero queda elegido para ver horas sin tocar nada
    const { data: daysData, isLoading: loadingDays } = useTrainerAvailableDays(id, sportId, minutes);
    const days = useMemo(() => daysData ?? [], [daysData]);
    useEffect(() => {
        if (!daysData) return;
        if (!date || !daysData.some((d) => d.date === date)) {
            setDate(daysData[0]?.date ?? null);
            setPicked(null);
        }
    }, [daysData, date]);

    const { data: availability, isFetching: loadingSlots } = useTrainerAvailability(id, date, sportId, minutes);
    const options = useMemo(() => availability?.options ?? [], [availability]);
    // Horas agrupadas por momento del día (hora AR)
    const dayGroups = useMemo(() => {
        const groups = [
            { key: "morning", label: "Mañana", items: [] as ClassOption[] },
            { key: "afternoon", label: "Tarde", items: [] as ClassOption[] },
            { key: "night", label: "Noche", items: [] as ClassOption[] },
        ];
        // Con pocas horas, una sola grilla sin títulos (partirlas se ve fragmentado)
        if (options.length <= GROUP_HOURS_FROM - 1) return [{ key: "all", label: "", items: options }];
        for (const o of options) {
            const h = arHourOf(o.start);
            groups[h < 12 ? 0 : h < 19 ? 1 : 2].items.push(o);
        }
        return groups.filter((g) => g.items.length > 0);
    }, [options]);

    if (isLoading) return <Shell><div className="flex justify-center py-12"><Spinner size="lg" /></div></Shell>;
    if (error || !t) {
        return (
            <Shell>
                <p className="text-default-500">Este entrenador no está disponible.</p>
                <Button as={Link} href="/entrenadores" variant="bordered" className="mt-4">Ver entrenadores</Button>
            </Shell>
        );
    }

    const onSport = (v: string) => {
        const s = t.sports.find((x) => x.id === v);
        setSportId(v);
        setMinutes(s ? Math.min(...s.durations) : null);
        setDate(null);
        setPicked(null);
    };

    const onConfirm = () => {
        if (!picked || !sportId) return;
        book.mutate(
            { trainerId: t.trainerId, sportId, start: picked.start, minutes: picked.minutes, expectedTotal: picked.total },
            {
                onSuccess: () => {
                    confirm.onClose();
                    setPicked(null);
                    addToast("¡Clase reservada! Te mandamos la confirmación por email.");
                    router.push("/bookings?tab=classes");
                },
                onError: (e) => addToast(e.message),
            },
        );
    };

    const enough = !picked || balance >= picked.total;
    // Resumen del encabezado: días en que da clases y precio más bajo por hora
    const weekdays = [...new Set(t.slots.map((s) => s.dayOfWeek))];
    const prices = t.slots.flatMap((s) => (s.finalGroup != null ? [s.finalIndividual, s.finalGroup] : [s.finalIndividual]));
    const minPrice = prices.length > 0 ? Math.min(...prices) : null;

    const onSeries = (payMode: ClassPayMode) => {
        if (!picked || !sportId) return;
        setSeriesError(null);
        series.mutate(
            { trainerId: t.trainerId, sportId, start: picked.start, minutes: picked.minutes, payMode, expectedTotal: picked.total },
            {
                onSuccess: (r) => {
                    seriesModal.onClose();
                    setPicked(null);
                    addToast(r.skippedCount > 0
                        ? `Clase fija creada: ${r.createdCount} fechas (${r.skippedCount} no estaban disponibles).`
                        : `Clase fija creada: ${r.createdCount} fechas.`);
                    router.push("/bookings?tab=classes");
                },
                onError: (e) => setSeriesError(e.message),
            },
        );
    };

    return (
        <Shell>
            <Button as={Link} href="/entrenadores" variant="light" size="sm" startContent={<ChevronLeftIcon className="h-4 w-4" />}>
                Entrenadores
            </Button>

            {/* 1. Encabezado: quién es, qué enseña y los datos clave */}
            <Card shadow="none" className="mt-3 bg-content1">
                <CardBody className="gap-5 p-5 sm:flex-row sm:items-center sm:gap-6 sm:p-6">
                    <Avatar src={t.avatarUrl ?? undefined} name={`${t.firstName} ${t.lastName}`} className="h-20 w-20 shrink-0 text-xl" />
                    <div className="min-w-0 flex-1">
                        <h1 className="text-2xl font-bold leading-tight">{t.firstName} {t.lastName}</h1>
                        <div className="mt-2 flex flex-wrap gap-1">
                            {t.sports.map((s) => (
                                <Chip key={s.id} size="sm" variant="flat" color="primary" classNames={{ content: "font-medium" }}>{s.name}</Chip>
                            ))}
                        </div>
                        {t.bio && <p className="mt-3 text-default-500">{t.bio}</p>}
                        <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-1.5 text-sm text-default-500">
                            {weekdays.length > 0 && (
                                <li className="flex items-center gap-1.5">
                                    <CalendarDaysIcon className="h-4 w-4" aria-hidden="true" />
                                    <span className="first-letter:uppercase">{daysLabel(weekdays)}</span>
                                </li>
                            )}
                            <li className="flex items-center gap-1.5">
                                <UsersIcon className="h-4 w-4" aria-hidden="true" />
                                {studentsLabel(t.students ?? 0)}
                            </li>
                        </ul>
                    </div>
                    {minPrice != null && (
                        <div className="border-t border-divider pt-4 sm:border-l sm:border-t-0 sm:pl-6 sm:pt-0 sm:text-right">
                            <p className="text-xs text-default-500">Desde</p>
                            <p className="leading-tight"><Credits amount={minPrice} className="text-2xl font-semibold" /></p>
                            <p className="text-xs text-default-500">por hora</p>
                        </div>
                    )}
                </CardBody>
            </Card>

            <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start">
                {/* 2. Información: se lee */}
                <div className="min-w-0 space-y-8">
            {t.experience && (
                        <section aria-labelledby="experiencia">
                            <h2 id="experiencia" className="text-lg font-semibold">Experiencia</h2>
                            <p className="mt-2 whitespace-pre-line text-sm leading-6 text-default-600">{t.experience}</p>
                </section>
            )}

                    <section aria-labelledby="horarios">
                        <h2 id="horarios" className="text-lg font-semibold">Horarios y precios</h2>
                        <ul className="mt-3 space-y-3">
                    {t.slots.map((s) => (
                        <li key={s.id}>
                            <Card shadow="none" className="bg-content1">
                                <CardBody className="gap-4 p-4 sm:flex-row sm:items-start sm:justify-between">
                                    <div className="min-w-0 space-y-2">
                                        <p className="text-xs font-medium uppercase tracking-wide text-primary">{WEEKDAYS[s.dayOfWeek]}</p>
                                        <p className="text-base font-semibold leading-tight">{slotRangeLabel(s)}</p>
                                        <ul className="space-y-1 text-sm text-default-500">
                                            <li className="flex items-start gap-1.5">
                                                <MapPinIcon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                                                {s.venueId ? (
                                                    // Complejo registrado: abre su perfil
                                                    <button type="button" onClick={() => setVenueId(s.venueId)}
                                                        className="min-w-0 break-words text-left text-primary underline-offset-2 hover:underline"
                                                        aria-label={`Ver el complejo: ${s.location}`}>
                                                        {s.location}
                                                    </button>
                                                ) : (
                                                        <span className="min-w-0 break-words">{s.location}</span>
                                                )}
                                            </li>
                                            <li className="flex items-center gap-1.5">
                                                <ClockIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
                                                Clases de {durationsLabel(s.durations)}
                                            </li>
                                            <li className="flex items-center gap-1.5">
                                                <UsersIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
                                                {s.maxStudents > 1 ? `Grupal, hasta ${s.maxStudents} alumnos` : "Individual"}
                                            </li>
                                        </ul>
                                        {(s.sports.length > 0 || s.audience) && (
                                            <div className="flex flex-wrap gap-1 pt-1">
                                                {s.sports.map((x) => <Chip key={x.id} size="sm" variant="flat">{x.name}</Chip>)}
                                                {/* Categorías y para quién (migración 102): "Pádel · 7ª, 8ª · Femenino" */}
                                                {(s.categories ?? []).length > 0 && (
                                                    <Chip size="sm" variant="flat" color="primary">{categoriesLabel(s.categories)}</Chip>
                                                )}
                                                <Chip size="sm" variant="flat" color="secondary">{audienceLabel(s.audience)}</Chip>
                                            </div>
                                        )}
                                    </div>
                                    <div className="shrink-0 space-y-2 border-t border-divider pt-3 sm:border-0 sm:pt-0 sm:text-right">
                                        <div>
                                            <p className="text-xs text-default-500">Individual</p>
                                            <p><Credits amount={s.finalIndividual} className="text-lg font-semibold" /><span className="text-xs text-default-500"> / hora</span></p>
                                        </div>
                                        {s.finalGroup != null && (
                                            <div>
                                                <p className="text-xs text-default-500">Grupal, por persona</p>
                                                <p><Credits amount={s.finalGroup} className="text-lg font-semibold" /><span className="text-xs text-default-500"> / hora</span></p>
                                            </div>
                                        )}
                                    </div>
                                </CardBody>
                            </Card>
                        </li>
                    ))}
                        </ul>
            </section>
                </div>

                {/* 3. Reserva: la acción, fija al costado en pantallas grandes */}
                <aside aria-labelledby="reservar" className="lg:sticky lg:top-20">
                    <Card shadow="none" className="bg-content1">
                        <CardBody className="p-5">
                <h2 id="reservar" className="text-lg font-semibold">Reservar una clase</h2>
                {t.isMe ? (
                    <p className="mt-2 text-sm text-default-500">Este es tu perfil: no podés reservarte una clase.</p>
                ) : (
                    <>
                        <p className="mt-1 text-sm text-default-500">
                            Se reserva con 24 horas de anticipación o más y hasta {MAX_DAYS} días adelante. Podés cancelar hasta 24 horas antes y te devolvemos el 100%.
                        </p>
                                        {/* Deporte y duración: solo si hay más de una opción */}
                                        {(t.sports.length > 1 || durationOptions.length > 1) && (
                                            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-1">
                                                {t.sports.length > 1 && (
                                                    <Select label="Deporte" variant="bordered" disallowEmptySelection
                                                        selectedKeys={sportId ? [sportId] : []}
                                                        onSelectionChange={(k: any) => onSport(String(Array.from(k)[0]))}>
                                                        {t.sports.map((s) => <SelectItem key={s.id}>{s.name}</SelectItem>)}
                                                    </Select>
                                                )}
                                                {durationOptions.length > 1 && (
                                                    <Select label="Duración" variant="bordered" disallowEmptySelection
                                                        selectedKeys={minutes ? [String(minutes)] : []}
                                                        onSelectionChange={(k: any) => { setMinutes(Number(Array.from(k)[0])); setDate(null); setPicked(null); }}>
                                                        {durationOptions.map((m) => <SelectItem key={String(m)}>{durationLabel(m)}</SelectItem>)}
                                                    </Select>
                                                )}
                                            </div>
                                        )}

                                        {/* 1. Días con horarios libres */}
                                        <div className="mt-5">
                                            <div className="flex items-baseline justify-between">
                                                <h3 className="text-sm font-semibold">Elegí el día</h3>
                                                {/* Si hay selector de duración, ya se ve ahí: no se repite */}
                                                {minutes && durationOptions.length <= 1 && (
                                                    <span className="text-xs text-default-500">Clases de {durationLabel(minutes)}</span>
                                                )}
                                            </div>
                                            {loadingDays ? (
                                                <div className="mt-3"><Spinner size="sm" /></div>
                                            ) : days.length === 0 ? (
                                                <p className="mt-2 rounded-lg bg-default-100 px-3 py-3 text-sm text-default-500">
                                                    No tiene horarios libres en los próximos {MAX_DAYS} días.
                                                </p>
                                            ) : (
                                                <ul className="-mx-1 mt-3 flex gap-2 overflow-x-auto px-1 pb-2" aria-label="Días con horarios libres">
                                                    {days.map((d) => {
                                                        const p = dayParts(d.date);
                                                        const active = d.date === date;
                                                        return (
                                                            <li key={d.date} className="shrink-0">
                                                                <button type="button" aria-pressed={active}
                                                                    aria-label={`${p.weekday} ${p.day} ${p.month}, ${d.slots} ${d.slots === 1 ? "horario" : "horarios"}`}
                                                                    onClick={() => { setDate(d.date); setPicked(null); }}
                                                                    className={`flex w-[4.5rem] flex-col items-center rounded-xl border px-2 py-2.5 ${active
                                                                        ? SELECTED
                                                                        : "border-divider bg-background text-foreground hover:border-primary"}`}>
                                                                    <span className={`text-xs ${active ? "text-white/85" : "text-default-500"}`}>{p.weekday}</span>
                                                                    <span className={`text-xl font-semibold leading-tight ${active ? "text-white!" : ""}`}>{p.day}</span>
                                                                    <span className={`text-xs ${active ? "text-white/85" : "text-default-500"}`}>{p.month}</span>
                                                                    <span className={`mt-1 text-[10px] ${active ? "text-white/85" : "text-primary"}`}>
                                                                        {d.slots} {d.slots === 1 ? "horario" : "horarios"}
                                                                    </span>
                                                                </button>
                                                            </li>
                                                        );
                                                    })}
                                                </ul>
                                            )}
                        </div>

                                        {/* 2. Horas del día elegido, por momento del día */}
                                        {date && days.length > 0 && (
                                            <div className="mt-4">
                                                <h3 className="text-sm font-semibold">Elegí la hora</h3>
                                                {loadingSlots ? (
                                                    <div className="mt-3"><Spinner size="sm" /></div>
                                                ) : options.length === 0 ? (
                                                        <p className="mt-2 text-sm text-default-500">Ese día ya no tiene horarios libres. Elegí otro.</p>
                                                    ) : (
                                                            <div className="mt-2 space-y-3">
                                                                {dayGroups.map((g) => (
                                                                    <div key={g.key}>
                                                                        {g.label && <p className="mb-1.5 text-xs text-default-500">{g.label}</p>}
                                                                        <ul className="grid grid-cols-3 gap-2" aria-label={g.label ? `Horarios de la ${g.label.toLowerCase()}` : "Horarios libres"}>
                                                                            {g.items.map((o) => {
                                                                                const active = picked?.start === o.start;
                                                                                return (
                                                                                    <li key={o.start}>
                                                                                        <button type="button" aria-pressed={active} disabled={o.already}
                                                                                            onClick={() => setPicked(o)}
                                                                                            className={`flex w-full flex-col items-center rounded-lg border px-1 py-2 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-50 ${active
                                                                                                ? SELECTED
                                                                                                : "border-divider bg-background text-foreground hover:border-primary"}`}>
                                                                                            {formatTimeAr(o.start)}
                                                                                            {o.isGroup && (
                                                                                                <span className={`text-[10px] font-normal ${active ? "text-white/85" : "text-default-500"}`}>
                                                                                                    {o.already ? "ya reservaste" : `${o.spotsLeft} ${o.spotsLeft === 1 ? "lugar" : "lugares"}`}
                                                                                                </span>
                                                                                            )}
                                                                                        </button>
                                                                                    </li>
                                                                                );
                                                                            })}
                                                                        </ul>
                                                                    </div>
                                                                ))}
                                                    </div>
                                                )}
                                            </div>
                                        )}

                        {picked && (
                                            <div className="mt-5 space-y-4 border-t border-divider pt-5">
                                                <div className="text-sm">
                                                    <p className="font-semibold first-letter:uppercase">{formatDateAr(picked.start)}</p>
                                                    <p className="text-default-500">{formatTimeAr(picked.start)} a {formatTimeAr(picked.end)}</p>
                                                    <p className="mt-1 flex items-start gap-1.5 text-default-500">
                                                        <MapPinIcon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                                                        <span className="min-w-0 break-words">{picked.location}</span>
                                                    </p>
                                                </div>
                                                <div className="flex items-baseline justify-between">
                                                    <span className="text-sm text-default-500">Total</span>
                                                    <Credits amount={picked.total} className="text-xl font-semibold" />
                                                </div>
                                                {isAuthenticated ? (
                                                    <div className="flex flex-col gap-3">
                                                        <Checkbox isSelected={weekly} onValueChange={setWeekly} size="sm">
                                                            Repetir todas las semanas (clase fija, 8 fechas)
                                                        </Checkbox>
                                                        <Button color="primary" className="w-full sm:w-full"
                                                            onPress={() => { if (weekly) { setSeriesError(null); seriesModal.onOpen(); } else confirm.onOpen(); }}>
                                                            {weekly ? "Crear clase fija" : "Reservar"}
                                                        </Button>
                                                    </div>
                                                ) : (
                                                    <Button as={Link} href="/login" color="primary" className="w-full sm:w-full">Iniciá sesión para reservar</Button>
                                                )}
                                            </div>
                        )}
                    </>
                )}
                        </CardBody>
                    </Card>
                </aside>
            </div>

            <Modal isOpen={confirm.isOpen} onClose={confirm.onClose} placement="center" scrollBehavior="inside">
                <ModalContent>
                    <ModalHeader>Confirmar clase</ModalHeader>
                    <ModalBody className="gap-3">
                        {picked && (
                            <dl className="grid grid-cols-[auto,1fr] gap-x-4 gap-y-1 text-sm">
                                <dt className="text-default-500">Entrenador</dt><dd>{t.firstName} {t.lastName}</dd>
                                <dt className="text-default-500">Deporte</dt><dd>{sport?.name} ({picked.isGroup ? `grupal, hasta ${picked.capacity}` : "individual"})</dd>
                                <dt className="text-default-500">Lugar</dt><dd>{picked.location}</dd>
                                <dt className="text-default-500">Fecha</dt><dd>{formatDateAr(picked.start)}</dd>
                                <dt className="text-default-500">Horario</dt>
                                <dd className="flex items-center gap-1"><ClockIcon className="h-4 w-4" />{formatTimeAr(picked.start)} a {formatTimeAr(picked.end)} ({durationLabel(picked.minutes)})</dd>
                                {picked.isGroup && (<><dt className="text-default-500">Lugares</dt>
                                    <dd className="flex items-center gap-1"><UsersIcon className="h-4 w-4" />{picked.spotsLeft} libres</dd></>)}
                                <dt className="text-default-500">Total</dt><dd className="font-semibold">{formatPoints(picked.total)}</dd>
                                <dt className="text-default-500">Tu saldo</dt><dd>{loadingBalance ? "…" : formatPoints(balance)}</dd>
                            </dl>
                        )}
                        {picked && !loadingBalance && !enough && <InsufficientBalance needed={picked.total} available={balance} />}
                        <p className="text-xs text-default-500">Se paga ahora con tus créditos. Podés cancelar hasta 24 horas antes del inicio y te devolvemos el 100%.</p>
                    </ModalBody>
                    <ModalFooter>
                        <Button variant="light" onPress={confirm.onClose}>Volver</Button>
                        <Button color="primary" isLoading={book.isPending} isDisabled={loadingBalance || !enough} onPress={onConfirm}>
                            Pagar y reservar
                        </Button>
                    </ModalFooter>
                </ModalContent>
            </Modal>
            <VenueProfileModal venueId={venueId} onClose={() => setVenueId(null)} />
            {picked && (
                <RecurringPayModal
                    isOpen={seriesModal.isOpen}
                    onClose={seriesModal.onClose}
                    pricePerDate={picked.total}
                    dates={8}
                    balance={balance}
                    firstWithin24h={false}
                    isLoading={series.isPending}
                    error={seriesError}
                    onConfirm={onSeries}
                    noun="clase fija"
                    feminine
                />
            )}
        </Shell>
    );
}

function Shell({ children }: { children: React.ReactNode }) {
    return (
        <div className="flex min-h-screen flex-col">
            <Navbar />
            <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8">{children}</main>
        </div>
    );
}
