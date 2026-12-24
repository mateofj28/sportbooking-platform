"use client";

// Aviso de postulación (Req. 12.1, 13.5): se omite cuando se llega desde "Mis hijos" (?desde=hijos).
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";

function Banner({ className }: { className?: string }) {
    const params = useSearchParams();
    if (params.get("desde") === "hijos") return null;
    return (
        <div className={className}>
            <p className="font-semibold">Postulá a tu hijo/a</p>
            <p className="text-sm text-default-500">
                Para acceder a la evaluación se abona la primera cuota. Si no queda seleccionado/a, te reintegramos el 100% del dinero.
            </p>
        </div>
    );
}

export function ApplyBanner({ className }: { className?: string }) {
    return <Suspense fallback={null}><Banner className={className} /></Suspense>;
}
