"use client";

import { Button, Link, Input, Card, CardBody, Avatar } from "@heroui/react";
import { Navbar } from "@/components/layout/navbar";
import { ArrowRightIcon, BoltIcon, CalendarIcon, CheckCircleIcon, ClockIcon, MagnifyingGlassIcon, MapPinIcon, ShieldCheckIcon, StarIcon, TrophyIcon, UsersIcon } from "@heroicons/react/24/outline";
import { useRouter } from "next/navigation";
import { useState } from "react";

export default function HomePage() {
    const router = useRouter();
    const [searchQuery, setSearchQuery] = useState("");

    const handleSearch = () => {
        router.push(`/facilities${searchQuery ? `?search=${searchQuery}` : ""}`);
    };

    return (
        <div className="flex min-h-screen flex-col bg-background">
            <Navbar />

            <main className="flex-1">
                {/* ===== HERO ===== */}
                <section className="relative overflow-hidden bg-gradient-to-r from-blue-400 to-blue-900 dark:from-[#1f1f21] dark:to-[#1a1a2e]">
                    <div className="absolute top-0 right-0 -z-0 h-[500px] w-[500px] rounded-full bg-white/5 blur-[100px]" />
                    <div className="absolute bottom-0 left-0 -z-0 h-[400px] w-[400px] rounded-full bg-blue-500/10 dark:bg-blue-500/5 blur-[100px]" />

                    <div className="relative z-10 mx-auto max-w-7xl px-6 py-16 md:py-24 lg:py-28">
                        <div className="grid items-center gap-12 lg:grid-cols-2">
                            {/* Left - Copy */}
                            <div>
                                <span className="inline-flex items-center gap-2 rounded-full bg-white/15 px-4 py-1.5 text-xs font-semibold text-white uppercase tracking-wider">
                                    <BoltIcon className="h-3 w-3" />
                                    La app de reservas deportivas
                                </span>

                                <h1 className="mt-6 text-4xl font-extrabold leading-[1.1] tracking-tight text-white md:text-5xl lg:text-6xl">
                                    Tu cancha favorita,{" "}
                                    <span className="text-blue-200 dark:text-blue-400">
                                        cuando quieras
                                    </span>
                                </h1>

                                <p className="mt-5 max-w-lg text-base text-white/80 leading-relaxed md:text-lg">
                                    Buscá, compará y reservá instalaciones deportivas en segundos.
                                    Sin llamadas, sin esperas. Más de 500 canchas disponibles.
                                </p>

                                <div className="mt-8 flex max-w-md items-center gap-2">
                                    <Input
                                        placeholder="¿Qué deporte buscás?"
                                        size="lg"
                                        radius="full"
                                        variant="bordered"
                                        value={searchQuery}
                                        onValueChange={setSearchQuery}
                                        onKeyDown={(e) => e.key === "Enter" && handleSearch()}
                                        startContent={<MagnifyingGlassIcon className="h-4 w-4 text-white/60" />}
                                        classNames={{
                                            inputWrapper: "bg-white/10 dark:bg-white/5 shadow-sm border-white/20 dark:border-white/10",
                                            input: "text-white placeholder:text-white/50",
                                        }}
                                    />
                                    <Button
                                        color="primary"
                                        size="lg"
                                        radius="full"
                                        isIconOnly
                                        className="shadow-lg shadow-primary/30"
                                        onPress={handleSearch}
                                    >
                                        <ArrowRightIcon className="h-5 w-5" />
                                    </Button>
                                </div>

                                <div className="mt-8 flex items-center gap-6">
                                    <div className="flex -space-x-2">
                                        {[1, 2, 3, 4, 5].map((i) => (
                                            <Avatar
                                                key={i}
                                                size="sm"
                                                className="border-2 border-background"
                                                name={`U${i}`}
                                                color="primary"
                                            />
                                        ))}
                                    </div>
                                    <div>
                                        <div className="flex items-center gap-1">
                                            {[1, 2, 3, 4, 5].map((i) => (
                                                <StarIcon key={i} className="h-3.5 w-3.5 fill-warning text-warning" />
                                            ))}
                                        </div>
                                        <p className="text-xs text-white/70">+2,000 usuarios activos</p>
                                    </div>
                                </div>
                            </div>

                            {/* Right - Visual */}
                            <div className="relative hidden lg:block">
                                <div className="relative rounded-2xl bg-content1 p-6 shadow-2xl shadow-primary/10 border border-default-100">
                                    <div className="space-y-4">
                                        <div className="flex items-center justify-between">
                                            <h3 className="text-sm font-bold">Disponible hoy</h3>
                                            <span className="text-xs text-primary font-medium">Ver todo →</span>
                                        </div>
                                        {[
                                            { name: "Cancha de Fútbol 5", sport: "Fútbol", time: "18:00 - 19:00", price: "$25" },
                                            { name: "Pista de Pádel 1", sport: "Pádel", time: "19:00 - 20:00", price: "$35" },
                                            { name: "Cancha de Tenis A", sport: "Tenis", time: "20:00 - 21:00", price: "$30" },
                                        ].map((item, i) => (
                                            <div
                                                key={i}
                                                className="flex items-center justify-between rounded-xl bg-default-50 p-3"
                                            >
                                                <div className="flex items-center gap-3">
                                                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10">
                                                        <TrophyIcon className="h-4 w-4 text-primary" />
                                                    </div>
                                                    <div>
                                                        <p className="text-sm font-medium">{item.name}</p>
                                                        <p className="text-xs text-default-400">{item.sport} • {item.time}</p>
                                                    </div>
                                                </div>
                                                <div className="text-right">
                                                    <p className="text-sm font-bold text-success">{item.price}</p>
                                                    <p className="text-[10px] text-default-400">por turno</p>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                                <div className="absolute -top-4 -right-4 rounded-xl bg-success/90 px-3 py-2 text-white shadow-lg">
                                    <p className="text-xs font-bold">✓ Reserva confirmada</p>
                                </div>
                                <div className="absolute -bottom-3 -left-3 rounded-xl bg-content1 px-3 py-2 shadow-lg border border-default-100">
                                    <p className="text-xs font-medium text-foreground flex items-center gap-1">
                                        <ClockIcon className="h-3 w-3 text-primary" />
                                        Confirmación inmediata
                                    </p>
                                </div>
                            </div>
                        </div>
                    </div>
                </section>

                {/* ===== HOW IT WORKS ===== */}
                <section className="border-t border-divider bg-content1 dark:bg-default-50/30 px-6 py-20">
                    <div className="mx-auto max-w-5xl">
                        <div className="text-center mb-14">
                            <h2 className="text-3xl font-bold">
                                Reservá en <span className="text-primary">3 simples pasos</span>
                            </h2>
                            <p className="mt-3 text-default-500">
                                Sin complicaciones, sin llamadas
                            </p>
                        </div>

                        <div className="grid gap-8 md:grid-cols-3">
                            <StepCard step={1} icon={<MagnifyingGlassIcon className="h-6 w-6" />} title="Buscá" description="Filtrá por deporte, ubicación, fecha y horario disponible" />
                            <StepCard step={2} icon={<CalendarIcon className="h-6 w-6" />} title="Elegí tu horario" description="Seleccioná el día y la hora que más te convenga" />
                            <StepCard step={3} icon={<CheckCircleIcon className="h-6 w-6" />} title="¡Listo!" description="Confirmá tu reserva y recibí la notificación al instante" />
                        </div>
                    </div>
                </section>

                {/* ===== STATS ===== */}
                <section className="px-6 py-16 bg-gradient-to-r from-primary to-primary-700 dark:from-blue-950 dark:to-indigo-950">
                    <div className="mx-auto max-w-5xl">
                        <div className="grid gap-8 text-center text-white sm:grid-cols-2 lg:grid-cols-4">
                            <div>
                                <p className="text-4xl font-extrabold">500+</p>
                                <p className="mt-1 text-sm text-white/70">Canchas disponibles</p>
                            </div>
                            <div>
                                <p className="text-4xl font-extrabold">6</p>
                                <p className="mt-1 text-sm text-white/70">Deportes</p>
                            </div>
                            <div>
                                <p className="text-4xl font-extrabold">2,000+</p>
                                <p className="mt-1 text-sm text-white/70">Usuarios activos</p>
                            </div>
                            <div>
                                <p className="text-4xl font-extrabold">98%</p>
                                <p className="mt-1 text-sm text-white/70">Satisfacción</p>
                            </div>
                        </div>
                    </div>
                </section>

                {/* ===== FEATURES ===== */}
                <section className="px-6 py-20 bg-default-50 dark:bg-background">
                    <div className="mx-auto max-w-6xl">
                        <div className="text-center mb-14">
                            <h2 className="text-3xl font-bold">
                                Todo lo que necesitás para jugar
                            </h2>
                            <p className="mt-3 text-default-500 max-w-xl mx-auto">
                                Una plataforma completa para deportistas y administradores de complejos deportivos
                            </p>
                        </div>

                        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                            <FeatureCard icon={<TrophyIcon className="h-5 w-5 text-primary" />} title="Múltiples deportes" description="Fútbol, tenis, pádel, básquet, vóley y más. Todo en un solo lugar." />
                            <FeatureCard icon={<ClockIcon className="h-5 w-5 text-success" />} title="Disponibilidad en tiempo real" description="Consultá horarios actualizados y reservá al instante, sin sorpresas." />
                            <FeatureCard icon={<MapPinIcon className="h-5 w-5 text-secondary" />} title="Múltiples complejos" description="Encontrá la cancha más cercana y compará precios entre complejos." />
                            <FeatureCard icon={<ShieldCheckIcon className="h-5 w-5 text-warning" />} title="Reserva segura" description="Tu reserva queda confirmada al instante. Cancelación flexible." />
                            <FeatureCard icon={<UsersIcon className="h-5 w-5 text-danger" />} title="Gestión de equipos" description="Organizá partidos, invitá a tus amigos y gestioná tus reservas grupales." />
                            <FeatureCard icon={<BoltIcon className="h-5 w-5 text-primary" />} title="Panel administrativo" description="Si tenés un complejo, gestioná reservas, precios y horarios fácilmente." />
                        </div>
                    </div>
                </section>

                {/* ===== CTA FOR OWNERS ===== */}
                <section className="px-6 py-20 bg-default-50 dark:bg-[#1f1f21]">
                    <div className="mx-auto max-w-4xl">
                        <Card className="overflow-hidden border-0 bg-gradient-to-br from-primary-500 via-secondary-500 to-violet-600 dark:from-blue-700 dark:via-indigo-700 dark:to-violet-800 shadow-2xl dark:shadow-indigo-950/50">
                            <CardBody className="relative p-10 md:p-14">
                                <div className="absolute top-0 right-0 h-64 w-64 rounded-full bg-white/10 blur-2xl" />
                                <div className="absolute bottom-0 left-0 h-48 w-48 rounded-full bg-white/5 blur-2xl" />
                                <div className="relative z-10 max-w-lg">
                                    <h2 className="text-2xl font-bold text-white md:text-3xl">
                                        ¿Tenés un complejo deportivo?
                                    </h2>
                                    <p className="mt-4 text-white/80 leading-relaxed">
                                        Digitalizá tu negocio. Recibí reservas online 24/7, reducí las cancelaciones
                                        y aumentá la ocupación de tus canchas con nuestro panel de gestión.
                                    </p>
                                    <div className="mt-8 flex flex-wrap gap-3">
                                        <Button
                                            as={Link}
                                            href="/register"
                                            size="lg"
                                            radius="full"
                                            className="font-semibold bg-white text-indigo-700! hover:bg-white/90 shadow-md"
                                        >
                                            Registrá tu complejo
                                        </Button>
                                        <Button
                                            as={Link}
                                            href="/facilities"
                                            variant="bordered"
                                            size="lg"
                                            radius="full"
                                            className="font-semibold border-white/50 text-white! hover:bg-white/10"
                                        >
                                            Ver demo
                                        </Button>
                                    </div>
                                </div>
                            </CardBody>
                        </Card>
                    </div>
                </section>
            </main>
        </div>
    );
}

function StepCard({
    step,
    icon,
    title,
    description,
}: {
    step: number;
    icon: React.ReactNode;
    title: string;
    description: string;
}) {
    return (
        <div className="relative flex flex-col items-center text-center">
            <div className="relative mb-5">
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                    {icon}
                </div>
                <div className="absolute -top-2 -right-2 flex h-6 w-6 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-white">
                    {step}
                </div>
            </div>
            <h3 className="text-lg font-bold">{title}</h3>
            <p className="mt-2 text-sm text-default-500 leading-relaxed">{description}</p>
        </div>
    );
}

function FeatureCard({
    icon,
    title,
    description,
}: {
    icon: React.ReactNode;
    title: string;
    description: string;
}) {
    return (
        <div className="rounded-2xl border border-divider bg-content1 p-6">
            <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-default-100">
                {icon}
            </div>
            <h3 className="text-sm font-bold">{title}</h3>
            <p className="mt-2 text-xs text-default-500 leading-relaxed">{description}</p>
        </div>
    );
}
