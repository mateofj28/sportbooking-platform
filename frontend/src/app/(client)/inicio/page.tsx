"use client";

import { serverDate } from "@/lib/clock";
import { useMemo, useState, useEffect } from "react";
import { Card, CardBody, Chip, Button, Spinner, Input } from "@heroui/react";
import { getBookingStatusChip, isPayable } from "@/lib/booking-status";
import { formatTimeAr } from "@/lib/datetime";
import { PromoCarousel, adToSlide } from "@/components/shared/promo-carousel";
import { LocationNotice } from "@/components/shared/location-notice";
import { useActiveAdvertisements } from "@/hooks/use-advertisements";
import { useCurrentLocality } from "@/hooks/use-current-locality";
import { useAuthStore } from "@/stores/auth-store";
import { useBookings, usePriceChanges } from "@/hooks/use-bookings";
import { PayWithPointsButton } from "@/components/shared/pay-with-points-button";
import { PriceChangeNote } from "@/components/shared/price-change-note";
import { useSports } from "@/hooks/use-sports";
import { Navbar } from "@/components/layout/navbar";
import { useRouter } from "next/navigation";
import { ArrowRightIcon, ArrowUturnLeftIcon, CalendarIcon, ClockIcon, MagnifyingGlassIcon, MapPinIcon } from "@heroicons/react/24/outline";
import type { Booking } from "@/types";

/** ⚽ 🎾 etc. según el nombre del deporte */
function sportEmoji(name?: string): string {
    const key = (name || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    const map: Record<string, string> = {
        futbol: "⚽", futsal: "⚽", tenis: "🎾", padel: "🎾", padle: "🎾",
        basquetbol: "🏀", baloncesto: "🏀", voleibol: "🏐", volleyball: "🏐",
        yoga: "🧘", natacion: "🏊", boxeo: "🥊",
    };
    return map[key] || "🏆";
}

function formatDate(dateStr: string): string {
    return new Date(dateStr).toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long" });
}

const formatTime12h = formatTimeAr;

function formatPrice(value: number): string {
    return Math.round(Number(value)).toLocaleString("en-US");
}

export default function ClientHomePage() {
    const router = useRouter();
    const { user, isAuthenticated, isHydrated } = useAuthStore();
    const { data: priceChanges } = usePriceChanges();
    const [searchQuery, setSearchQuery] = useState("");

    useEffect(() => {
        if (isHydrated && !isAuthenticated) router.replace("/login");
    }, [isHydrated, isAuthenticated, router]);

    const { data: bookingsResponse, isLoading } = useBookings();
    const bookings = useMemo(() => (Array.isArray(bookingsResponse?.data) ? bookingsResponse.data : []), [bookingsResponse]);

    const { data: sports } = useSports();

    // Publicidad según la localidad en la que está el usuario AHORA (GPS), no según su perfil.
    // Sin ubicación precisa se ven las nacionales. Se pide recién con la sesión lista para no
    // disparar el cartel de permiso antes de tiempo.
    const location = useCurrentLocality(isHydrated && isAuthenticated);
    const { data: activeAds } = useActiveAdvertisements(location.locality?.code ?? null, location.ready);
    const slides = useMemo(() => (activeAds ?? []).map(adToSlide), [activeAds]);

    // Próximas reservas confirmadas (futuras), ordenadas por fecha
    const upcoming = useMemo(() => {
        const now = serverDate();
        return bookings
            .filter((b) => b.status === "CONFIRMED" && new Date(b.startDatetime) >= now)
            .sort((a, b) => new Date(a.startDatetime).getTime() - new Date(b.startDatetime).getTime())
            .slice(0, 3);
    }, [bookings]);

    // Canchas usadas antes (para "reservar de nuevo"), únicas por instalación
    const recentFacilities = useMemo(() => {
        const seen = new Set<string>();
        const result: Booking["facility"][] = [];
        for (const b of [...bookings].sort((a, b) => new Date(b.startDatetime).getTime() - new Date(a.startDatetime).getTime())) {
            if (b.facility && !seen.has(b.facility.id)) {
                seen.add(b.facility.id);
                result.push(b.facility);
            }
            if (result.length >= 4) break;
        }
        return result;
    }, [bookings]);

    const handleSearch = () => {
        const q = searchQuery.trim();
        router.push(`/facilities${q ? `?search=${encodeURIComponent(q)}` : ""}`);
    };

    if (!isHydrated) return <div className="flex min-h-screen items-center justify-center"><Spinner size="lg" /></div>;
    if (!isAuthenticated) return null;

    return (
        <div className="flex min-h-screen flex-col">
            <Navbar />
            <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-8 space-y-10">
                {/* 1. Saludo + búsqueda rápida */}
                <section>
                    <h1 className="text-2xl font-bold">Hola, {user?.firstName} 👋</h1>
                    <p className="text-sm text-default-500 mt-1">Agendá tu próximo partido</p>
                    {/* Un solo campo a todo el ancho: se busca con Enter ("Buscar" en el teclado del
                        celular) o con la flecha de la derecha. Lleva a Canchas con la búsqueda aplicada. */}
                    <form
                        role="search"
                        className="mt-4 max-w-xl"
                        onSubmit={(e) => { e.preventDefault(); handleSearch(); }}
                    >
                        <Input
                            type="search"
                            enterKeyHint="search"
                            aria-label="Buscar complejo o localidad"
                            placeholder="Buscar complejo o localidad…"
                            variant="bordered"
                            value={searchQuery}
                            onValueChange={setSearchQuery}
                            startContent={<MagnifyingGlassIcon className="h-4 w-4 flex-shrink-0 text-default-400" aria-hidden="true" />}
                            endContent={
                                <Button type="submit" isIconOnly size="sm" color="primary" radius="full" aria-label="Buscar" className="-mr-1">
                                    <ArrowRightIcon className="h-4 w-4" aria-hidden="true" />
                                </Button>
                            }
                        />
                    </form>
                </section>

                {/* Promociones (justo después del buscador) */}
                {location.ready && (
                    <section className="space-y-3" aria-label="Promociones">
                        <LocationNotice location={location} />
                        {slides.length > 0 && <PromoCarousel slides={slides} autoPlayMs={4000} />}
                    </section>
                )}

                {/* 2. Próximas reservas */}
                <section>
                    <div className="flex items-center justify-between mb-4">
                        <h2 className="text-lg font-bold">Tus próximas reservas</h2>
                        <Button as="a" href="/bookings" size="sm" variant="light" color="primary">Ver todas →</Button>
                    </div>
                    {isLoading ? (
                        <div className="flex justify-center py-8"><Spinner /></div>
                    ) : upcoming.length > 0 ? (
                        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                            {upcoming.map((b) => (
                                <Card key={b.id} isPressable onPress={() => router.push(`/bookings/${b.id}`)} className="border border-divider">
                                    <CardBody className="gap-2 p-4">
                                        <div className="flex items-center justify-between gap-2">
                                            <h3 className="font-semibold text-sm truncate">{b.facility.name}</h3>
                                            {(() => { const c = getBookingStatusChip(b); return <Chip size="sm" color={c.color} variant="flat">{c.label}</Chip>; })()}
                                        </div>
                                        <p className="text-xs text-default-400 flex items-center gap-1">
                                            <MapPinIcon className="h-3 w-3" /> {b.facility.venue?.name}
                                        </p>
                                        <p className="text-xs text-default-500 flex items-center gap-1">
                                            <CalendarIcon className="h-3 w-3" /> {formatDate(b.startDatetime)}
                                        </p>
                                        <p className="text-xs text-default-500 flex items-center gap-1">
                                            <ClockIcon className="h-3 w-3" /> {formatTime12h(b.startDatetime)} - {formatTime12h(b.endDatetime)}
                                        </p>
                                        <div className="mt-1 flex items-center justify-between">
                                            <div>
                                                <p className="text-sm font-bold text-success">${formatPrice(b.totalPrice)} ARS</p>
                                                {isPayable(b) && (
                                                    <PriceChangeNote change={priceChanges?.get(b.id)} />
                                                )}
                                            </div>
                                            {isPayable(b) && (
                                                <div onClick={(e) => e.stopPropagation()}>
                                                    <PayWithPointsButton bookingId={b.id} total={Number(b.totalPrice)} label="Pagar" />
                                                </div>
                                            )}
                                        </div>
                                    </CardBody>
                                </Card>
                            ))}
                        </div>
                    ) : (
                        <Card className="border border-divider">
                            <CardBody className="flex flex-col items-center py-10">
                                <CalendarIcon className="h-10 w-10 text-default-200" />
                                        <p className="mt-3 text-sm text-default-500">No tenés reservas próximas.</p>
                                <Button as="a" href="/facilities" size="sm" color="primary" variant="flat" className="mt-3">
                                    Explorar instalaciones
                                </Button>
                            </CardBody>
                        </Card>
                    )}
                </section>

                {/* 3. Reservar de nuevo */}
                {recentFacilities.length > 0 && (
                    <section>
                        <h2 className="text-lg font-bold mb-4">Reservar de nuevo</h2>
                        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                            {recentFacilities.map((f) => (
                                <Card
                                    key={f.id}
                                    isPressable
                                    onPress={() => router.push(`/facilities/${f.id}`)}
                                    className="border border-divider hover:border-primary transition-colors"
                                >
                                    <CardBody className="flex-row items-center gap-3 p-4">
                                        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-lg">
                                            {sportEmoji(f.sport?.name)}
                                        </div>
                                        <div className="min-w-0 flex-1">
                                            <p className="text-sm font-semibold truncate">{f.name}</p>
                                            <p className="text-xs text-default-400 truncate">{f.venue?.name}</p>
                                        </div>
                                        <ArrowUturnLeftIcon className="h-4 w-4 text-default-400 flex-shrink-0" />
                                    </CardBody>
                                </Card>
                            ))}
                        </div>
                    </section>
                )}

                {/* 4. Explorá por deporte */}
                {sports && sports.length > 0 && (
                    <section>
                        <h2 className="text-lg font-bold mb-4">Explorá por deporte</h2>
                        <div className="flex flex-wrap gap-3">
                            {sports.map((s) => (
                                <button
                                    key={s.id}
                                    type="button"
                                    onClick={() => router.push(`/facilities?sportId=${s.id}`)}
                                    className="flex items-center gap-2 rounded-full border border-divider px-4 py-2 text-sm font-medium hover:border-primary hover:text-primary transition-colors"
                                >
                                    <span className="text-base">{sportEmoji(s.name)}</span>
                                    {s.name}
                                </button>
                            ))}
                        </div>
                    </section>
                )}

            </main>
        </div>
    );
}
