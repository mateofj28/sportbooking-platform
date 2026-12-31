import type { ReactNode } from "react";
import { Chip } from "@heroui/react";
import { ClockIcon, MapPinIcon, UserGroupIcon } from "@heroicons/react/24/outline";
import { MediaImage } from "@/components/shared/media-image";
import { DateBadge } from "@/components/invitations/date-badge";
import { arDayParts, formatTimeAr } from "@/lib/datetime";

type ChipColor = "default" | "primary" | "secondary" | "success" | "warning" | "danger";

export interface InvitationCardProps {
    facilityName: string;
    venueName: string;
    startDatetime: string;
    endDatetime: string;
    organizerName: string | null;
    /** null = sin límite. */
    freeSpots: number | null;
    /** Opcionales: solo con ambos se dibuja la barra de cupo. */
    capacity?: number | null;
    occupied?: number;
    /** Foto de la cancha; si falta o falla, se muestra la portada por defecto. */
    imageUrl?: string | null;
    /** Deporte: chip sobre la portada, arriba a la izquierda. */
    sportName?: string | null;
    /** Etiqueta de la portada. Por defecto "Invitación". */
    badgeLabel?: string;
    badgeColor?: ChipColor;
    /** Reemplaza el título (por defecto, el nombre de la cancha). */
    title?: string;
    /** false oculta lugares y barra (ej. reserva cancelada). Por defecto true. */
    showSpots?: boolean;
    /** Estado y botones; va debajo de una línea divisoria. */
    children?: ReactNode;
}

function freeSpotsLabel(n: number | null): string {
    if (n === null) return "Sin límite de lugares";
    if (n <= 0) return "No quedan lugares";
    return `Quedan ${n} ${n === 1 ? "lugar" : "lugares"}`;
}

export function initialsOf(name: string): string {
    const letters = name
        .trim()
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((w) => w[0]!.toUpperCase());
    return letters.join("") || "?";
}

/** Marco común de las tarjetas de la pantalla del link (contenida, plana, con borde divider). */
export function InvitationShellCard({ children, className = "" }: { children: ReactNode; className?: string }) {
    return (
        <div className={`mx-auto w-full max-w-md overflow-hidden rounded-2xl border border-divider bg-content1 ${className}`}>
            {children}
        </div>
    );
}

export function InvitationCard({
    facilityName,
    venueName,
    startDatetime,
    endDatetime,
    organizerName,
    freeSpots,
    capacity,
    occupied,
    imageUrl,
    sportName,
    badgeLabel = "Invitación",
    badgeColor = "primary",
    title,
    showSpots = true,
    children,
}: InvitationCardProps) {
    const { weekday } = arDayParts(startDatetime);
    const showBar = typeof capacity === "number" && capacity > 0 && typeof occupied === "number";
    const pct = showBar ? Math.min(100, Math.max(0, Math.round((occupied! / capacity!) * 100))) : 0;

    return (
        <InvitationShellCard>
            <div className="relative h-36">
                <MediaImage
                    src={imageUrl}
                    alt={`Foto de la cancha ${facilityName}, ${venueName}`}
                    className="h-full w-full"
                />
                <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/50 to-transparent"
                />
                {sportName && (
                    <div className="absolute left-3 top-3">
                        <Chip size="sm" variant="flat" className="bg-content1 text-foreground">{sportName}</Chip>
                    </div>
                )}
                <div className="absolute bottom-3 left-3">
                    <Chip color={badgeColor} variant="solid" size="sm">{badgeLabel}</Chip>
                </div>
            </div>

            <div className="flex flex-col gap-4 p-4 sm:p-5">
                <div className="flex items-start gap-3">
                    <DateBadge iso={startDatetime} />
                    <div className="min-w-0 flex-1">
                        <h1 className="truncate text-lg font-bold leading-tight">{title ?? facilityName}</h1>
                        <p className="mt-1 flex items-center gap-1 text-sm text-default-500">
                            <MapPinIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
                            <span className="truncate">{venueName}</span>
                        </p>
                        <p className="mt-0.5 flex items-center gap-1 text-sm text-default-500">
                            <ClockIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
                            <span>
                                {formatTimeAr(startDatetime)} — {formatTimeAr(endDatetime)}
                                <span> · {weekday}</span>
                            </span>
                        </p>
                    </div>
                </div>

                {organizerName && (
                    <div className="flex items-center gap-3">
                        <div
                            aria-hidden="true"
                            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground"
                        >
                            {initialsOf(organizerName)}
                        </div>
                        <div className="min-w-0">
                            <p className="text-xs text-default-500">Te invita a jugar</p>
                            <p className="truncate text-sm font-semibold">{organizerName}</p>
                        </div>
                    </div>
                )}

                {showSpots && <div className="flex flex-col gap-2">
                    <p className="flex items-center gap-1.5 text-sm text-default-500">
                        <UserGroupIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>
                            {freeSpotsLabel(freeSpots)}
                            {showBar && (
                                <span className="text-xs">
                                    {" · "}
                                    {occupied} de {capacity} {capacity === 1 ? "lugar ocupado" : "lugares ocupados"}
                                </span>
                            )}
                        </span>
                    </p>
                    {showBar && (
                        <div
                            role="progressbar"
                            aria-label="Lugares ocupados"
                            aria-valuemin={0}
                            aria-valuemax={capacity!}
                            aria-valuenow={occupied!}
                            className="h-1.5 w-full rounded-full bg-default-100"
                        >
                            <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
                        </div>
                    )}
                </div>}
            </div>

            {children && <div className="flex flex-col gap-3 border-t border-divider p-4 sm:p-5">{children}</div>}
        </InvitationShellCard>
    );
}

/** Esqueleto de la tarjeta mientras carga. */
export function InvitationCardSkeleton() {
    return (
        <InvitationShellCard>
            <div role="status" aria-label="Cargando invitación" className="animate-pulse">
                <div className="h-36 bg-default-100" />
                <div className="flex flex-col gap-4 p-5">
                    <div className="flex gap-3">
                        <div className="h-16 w-16 rounded-xl bg-default-100" />
                        <div className="flex-1 space-y-2">
                            <div className="h-5 w-3/4 rounded bg-default-100" />
                            <div className="h-4 w-1/2 rounded bg-default-100" />
                            <div className="h-4 w-2/3 rounded bg-default-100" />
                        </div>
                    </div>
                    <div className="flex items-center gap-3">
                        <div className="h-10 w-10 rounded-full bg-default-100" />
                        <div className="flex-1 space-y-2">
                            <div className="h-3 w-1/3 rounded bg-default-100" />
                            <div className="h-4 w-1/2 rounded bg-default-100" />
                        </div>
                    </div>
                    <div className="h-4 w-1/3 rounded bg-default-100" />
                </div>
            </div>
        </InvitationShellCard>
    );
}
