"use client";

import { Button, Input, Link, Divider } from "@heroui/react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { loginSchema, type LoginFormData } from "@/lib/validations/auth.schema";
import { useAuth } from "@/hooks/use-auth";
import { useAuthStore } from "@/stores/auth-store";
import { useRouter } from "next/navigation";
import { ArrowRightIcon, EnvelopeIcon, EyeIcon, EyeSlashIcon, LockClosedIcon, TrophyIcon } from "@heroicons/react/24/outline";
import { useEffect, useState } from "react";
import { safeNextPath, withNext } from "@/lib/redirect";

function readNext(): string | null {
    if (typeof window === "undefined") return null;
    return safeNextPath(new URLSearchParams(window.location.search).get("next"));
}

export default function LoginPage() {
    const { login } = useAuth();
    const router = useRouter();
    const user = useAuthStore((s) => s.user);
    const [showPassword, setShowPassword] = useState(false);
    const [next, setNext] = useState<string | null>(null);

    useEffect(() => {
        setNext(readNext());
    }, []);

    const {
        register,
        handleSubmit,
        formState: { errors },
    } = useForm<LoginFormData>({
        resolver: zodResolver(loginSchema),
    });

    const onSubmit = (data: LoginFormData) => {
        login.mutate(data, {
            onSuccess: (result) => {
                // Si viene ?next= válido (ej. una invitación), se respeta aunque sea admin
                const target = readNext();
                if (target) {
                    router.push(target);
                    return;
                }
                // Navegar según el rol del usuario
                const role = result.user?.app_metadata?.role ?? 'CLIENT';
                if (role === "ADMIN" || role === "VENUE_ADMIN" || role === "TRAINER") {
                    router.push("/dashboard");
                } else {
                    router.push("/inicio");
                }
            },
        });
    };

    return (
        <div className="flex min-h-screen">
            {/* Left panel - branding */}
            <div className="hidden lg:flex lg:w-1/2 relative overflow-hidden bg-gradient-to-br from-primary via-primary-600 to-secondary items-center justify-center p-12">
                <div className="absolute inset-0 opacity-10">
                    <div className="absolute top-20 left-10 h-64 w-64 rounded-full bg-white/20 blur-3xl" />
                    <div className="absolute bottom-20 right-10 h-80 w-80 rounded-full bg-white/10 blur-3xl" />
                </div>
                <div className="relative z-10 max-w-md text-white">
                    <div className="flex items-center gap-3 mb-8">
                        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/20 backdrop-blur-sm">
                            <TrophyIcon className="h-6 w-6 text-white" />
                        </div>
                        <span className="text-2xl font-bold">SportBooking</span>
                    </div>
                    <h2 className="text-3xl font-bold leading-tight">
                        La forma más fácil de reservar tu cancha
                    </h2>
                    <p className="mt-4 text-white/70 leading-relaxed">
                        Accedé a cientos de instalaciones deportivas, elegí tu horario y
                        confirmá en segundos. Sin llamadas, sin esperas.
                    </p>
                    <div className="mt-10 space-y-4">
                        <FeatureItem text="Reserva confirmada al instante" />
                        <FeatureItem text="Cancelá hasta 24h antes sin costo" />
                        <FeatureItem text="Múltiples deportes y complejos" />
                    </div>
                </div>
            </div>

            {/* Right panel - form */}
            <div className="flex flex-1 flex-col items-center justify-center px-6 py-12 lg:px-12">
                <div className="w-full max-w-sm animate-fade-in">
                    {/* Mobile logo */}
                    <div className="mb-8 flex items-center gap-2 lg:hidden">
                        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary">
                            <TrophyIcon className="h-4 w-4 text-white" />
                        </div>
                        <span className="text-xl font-bold">SportBooking</span>
                    </div>

                    <div className="mb-8">
                        <h1 className="text-2xl font-bold text-foreground">¡Hola de nuevo!</h1>
                        <p className="mt-1 text-sm text-default-500">
                            Ingresá tus credenciales para continuar
                        </p>
                    </div>

                    <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-5">
                        <Input
                            {...register("email")}
                            label="Email"
                            placeholder="tu@email.com"
                            type="email"
                            variant="bordered"
                            size="lg"
                            startContent={<EnvelopeIcon className="h-4 w-4 text-default-400" />}
                            isInvalid={!!errors.email}
                            errorMessage={errors.email?.message}
                            classNames={{ inputWrapper: "bg-default-50", input: "text-foreground" }}
                        />
                        <Input
                            {...register("password")}
                            label="Contraseña"
                            placeholder="••••••••"
                            type={showPassword ? "text" : "password"}
                            variant="bordered"
                            size="lg"
                            startContent={<LockClosedIcon className="h-4 w-4 text-default-400" />}
                            endContent={
                                <button
                                    type="button"
                                    onClick={() => setShowPassword((v) => !v)}
                                    className="text-default-400 hover:text-default-600 focus:outline-none"
                                    aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
                                >
                                    {showPassword ? <EyeSlashIcon className="h-4 w-4" /> : <EyeIcon className="h-4 w-4" />}
                                </button>
                            }
                            isInvalid={!!errors.password}
                            errorMessage={errors.password?.message}
                            classNames={{ inputWrapper: "bg-default-50", input: "text-foreground" }}
                        />

                        <div className="flex justify-end">
                            <Link href="/forgot-password" size="sm" className="text-primary">
                                ¿Olvidaste tu contraseña?
                            </Link>
                        </div>

                        <Button
                            type="submit"
                            color="primary"
                            size="lg"
                            isLoading={login.isPending}
                            className="font-semibold shadow-lg shadow-primary/20"
                            endContent={!login.isPending && <ArrowRightIcon className="h-4 w-4" />}
                        >
                            Iniciar Sesión
                        </Button>

                        {login.isError && (
                            <div className="rounded-lg bg-danger-50 px-4 py-3 text-center text-sm text-danger">
                                {(login.error as any)?.message || "Error al iniciar sesión"}
                            </div>
                        )}
                    </form>

                    <Divider className="my-6" />

                    <p className="text-center text-sm text-default-500">
                        ¿No tenés cuenta?{" "}
                        <Link href={next ? withNext("/register", next) : "/register"} className="font-semibold text-primary">
                            Registrate gratis
                        </Link>
                    </p>
                </div>
            </div>
        </div>
    );
}

function FeatureItem({ text }: { text: string }) {
    return (
        <div className="flex items-center gap-3">
            <div className="flex h-6 w-6 items-center justify-center rounded-full bg-white/20">
                <svg className="h-3 w-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                </svg>
            </div>
            <span className="text-sm text-white/80">{text}</span>
        </div>
    );
}
