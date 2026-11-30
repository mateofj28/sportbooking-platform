"use client";

// ============================================================
// app/(client)/mensajes/page.tsx
// "Mensajes de mis entrenadores" (spec alumnos-mensajes): lo que los entrenadores le dejaron al alumno.
// Solo lectura. Al abrir la pantalla los mensajes quedan como vistos (el entrenador lo ve).
// ============================================================

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Avatar, Chip, Spinner } from "@heroui/react";
import { ChatBubbleLeftRightIcon } from "@heroicons/react/24/outline";
import { Navbar } from "@/components/layout/navbar";
import { useMarkMessagesSeen, useMyTrainerMessages } from "@/hooks/use-trainer-messages";
import { formatDateTimeAr } from "@/lib/datetime";
import { useAuthStore } from "@/stores/auth-store";

export default function MensajesPage() {
    const router = useRouter();
    const { isAuthenticated, isHydrated } = useAuthStore();
    const { data, isLoading, isError, error } = useMyTrainerMessages();
    const markSeen = useMarkMessagesSeen();

    // Los que llegaron sin ver se destacan en esta visita, aunque ya se marquen como vistos
    const [newIds, setNewIds] = useState<Set<string>>(new Set());
    const marked = useRef(false);

    useEffect(() => {
        if (isHydrated && !isAuthenticated) router.replace("/login");
    }, [isHydrated, isAuthenticated, router]);

    useEffect(() => {
        if (!data || marked.current) return;
        marked.current = true;
        const unseen = data.items.filter((m) => !m.seenAt).map((m) => m.id);
        if (unseen.length === 0) return;
        setNewIds(new Set(unseen));
        markSeen.mutate();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [data]);

    if (!isHydrated) return <div className="flex min-h-screen items-center justify-center"><Spinner size="lg" /></div>;
    if (!isAuthenticated) return null;

    const items = data?.items ?? [];

    return (
        <div className="flex min-h-screen flex-col">
            <Navbar />
            <main className="mx-auto w-full max-w-3xl flex-1 space-y-6 px-6 py-8">
                <div>
                    <h1 className="text-2xl font-bold">Mensajes de mis entrenadores</h1>
                    <p className="mt-1 text-sm text-default-500">Lo que tus entrenadores te dejaron después de las clases. Solo lo ves vos.</p>
                </div>

                {isLoading ? (
                    <div className="flex justify-center py-12"><Spinner size="lg" /></div>
                ) : isError ? (
                    <p role="alert" className="text-sm text-danger">{error?.message ?? "No se pudieron cargar tus mensajes"}</p>
                ) : items.length === 0 ? (
                    <div className="flex flex-col items-center gap-3 rounded-xl border border-divider py-12 text-center">
                        <ChatBubbleLeftRightIcon className="h-10 w-10 text-default-300" aria-hidden="true" />
                        <p className="text-default-500">Todavía no tenés mensajes</p>
                    </div>
                ) : (
                    <ul className="space-y-3" aria-label="Mensajes">
                        {items.map((m) => (
                            <li key={m.id} className="rounded-xl bg-content1 p-4">
                                <div className="flex items-center gap-3">
                                    <Avatar size="sm" src={m.trainerAvatarUrl ?? undefined} name={m.trainerName} />
                                    <div className="min-w-0 flex-1">
                                        <p className="truncate font-semibold">{m.trainerName}</p>
                                        <p className="text-xs text-default-500">
                                            {formatDateTimeAr(m.createdAt)}{m.editedAt ? " · editado" : ""}
                                        </p>
                                    </div>
                                    {newIds.has(m.id) && <Chip size="sm" variant="flat" color="primary">Nuevo</Chip>}
                                </div>
                                <p className="mt-3 whitespace-pre-wrap break-words text-sm">{m.body}</p>
                            </li>
                        ))}
                    </ul>
                )}
            </main>
        </div>
    );
}
