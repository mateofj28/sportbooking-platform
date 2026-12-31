import { arDayParts } from "@/lib/datetime";

/** Bloque de fecha (mes abreviado + día grande) en hora de Argentina. */
export function DateBadge({ iso, size = "md" }: { iso: string; size?: "sm" | "md" }) {
    const { day, month, weekday } = arDayParts(iso);
    const box = size === "sm" ? "h-14 w-14" : "h-16 w-16";
    const dayCls = size === "sm" ? "text-xl" : "text-2xl";
    return (
        <div
            className={`flex ${box} shrink-0 flex-col items-center justify-center rounded-xl border border-divider bg-background`}
            aria-label={`${weekday} ${day} de ${month}`}
        >
            <span className="text-[11px] font-medium uppercase leading-none tracking-wide text-primary">{month}</span>
            <span className={`mt-1 ${dayCls} font-bold leading-none`}>{day}</span>
        </div>
    );
}
