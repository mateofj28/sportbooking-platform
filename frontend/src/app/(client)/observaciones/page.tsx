"use client";

// Observaciones (vista de cliente): todo lo que los entrenadores dejan a un alumno.
//   - Observaciones y actividades que el entrenador escribe sobre el alumno (migraciones 103, 107).
//   - Trabajo realizado en cada clase (migración 108).
// El punto azul del menú se apaga al entrar (mark_trainer_notes_seen, migración 104).
import { Avatar, Card, CardBody, Spinner } from "@heroui/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { AcademicCapIcon, ChatBubbleBottomCenterTextIcon } from "@heroicons/react/24/outline";
import { Navbar } from "@/components/layout/navbar";
import {
    useMarkTrainerNotesSeen, useMyClassBookings, useMyTrainerNotes, useMyTrainerNotesUnseen, type MyTrainerNote,
} from "@/hooks/use-classes";
import { formatDateAr, formatDateTimeAr, formatTimeAr } from "@/lib/datetime";
import { useAuthStore } from "@/stores/auth-store";

function NoteCard({ n }: { n: MyTrainerNote }) {
    const name = `${n.trainer.firstName} ${n.trainer.lastName}`.trim();
    return (
        <Card shadow="none" className="w-full bg-content1">
            <CardBody className="gap-3 p-4">
                <div className="flex items-center gap-3">
                    <Avatar size="sm" src={n.trainer.avatarUrl ?? undefined} name={name} className="shrink-0" />
                    <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">{name}</p>
                        <p className="text-xs text-default-500">{formatDateTimeAr(n.createdAt)}{n.editedAt ? " · editada" : ""}</p>
                    </div>
                </div>
                <p className="whitespace-pre-wrap break-words text-sm">{n.body}</p>
            </CardBody>
        </Card>
    );
}

function Section({ id, title, hint, children }: { id: string; title: string; hint: string; children: React.ReactNode }) {
    return (
        <section aria-labelledby={id} className="space-y-3">
            <div>
                <h2 id={id} className="text-lg font-semibold">{title}</h2>
                <p className="text-sm text-default-500">{hint}</p>
            </div>
            {children}
        </section>
    );
}

export default function ObservationsPage() {
    const router = useRouter();
    const { isAuthenticated, isHydrated } = useAuthStore();
    const { data: notes, isLoading: loadingNotes } = useMyTrainerNotes();
    const { data: classes, isLoading: loadingClasses } = useMyClassBookings("HISTORY", 1, 50);
    const { data: unseen } = useMyTrainerNotesUnseen();
    const markSeen = useMarkTrainerNotesSeen();

    useEffect(() => { if (isHydrated && !isAuthenticated) router.replace("/login"); }, [isHydrated, isAuthenticated, router]);

    // Entrar a esta pantalla con las observaciones cargadas = verlas: se apaga el punto azul
    const hasNotes = (notes ?? []).length > 0;
    useEffect(() => {
        if (hasNotes && (unseen ?? 0) > 0 && !markSeen.isPending) markSeen.mutate();
    }, [hasNotes, unseen]); // eslint-disable-line react-hooks/exhaustive-deps

    const observations = (notes ?? []).filter((n) => (n.kind ?? "NOTE") === "NOTE");
    const activities = (notes ?? []).filter((n) => n.kind === "ACTIVITY");
    const classWork = (classes?.items ?? []).filter((b) => b.status !== "CANCELLED" && !!b.class.workDone);
    const loading = loadingNotes || loadingClasses;
    const empty = observations.length === 0 && activities.length === 0 && classWork.length === 0;

    return (
        <div className="flex min-h-screen flex-col">
            <Navbar />
            <main className="mx-auto w-full max-w-3xl flex-1 space-y-8 px-4 py-6 sm:px-6 sm:py-8">
                <div>
                    <h1 className="text-2xl font-bold">Observaciones</h1>
                    <p className="mt-1 text-sm text-default-500">Lo que tus entrenadores te dejan: observaciones, actividades para practicar y el trabajo realizado en cada clase.</p>
                </div>

                {loading || !isHydrated ? (
                    <div className="flex justify-center py-12"><Spinner size="lg" /></div>
                ) : empty ? (
                    <div className="rounded-xl border border-divider py-12 text-center">
                        <ChatBubbleBottomCenterTextIcon className="mx-auto h-10 w-10 text-default-300" aria-hidden="true" />
                        <p className="mt-3 text-default-500">Todavía no tenés observaciones.</p>
                        <p className="mt-1 text-xs text-default-400">Aparecen cuando un entrenador te deja una después de tus clases.</p>
                    </div>
                ) : (
                    <>
                        {observations.length > 0 && (
                            <Section id="obs" title="Observaciones de tus entrenadores" hint="Comentarios sobre cómo venís.">
                                {observations.map((n) => <NoteCard key={n.id} n={n} />)}
                            </Section>
                        )}
                        {activities.length > 0 && (
                            <Section id="act" title="Actividades para practicar" hint="Tareas que te dejó tu entrenador.">
                                {activities.map((n) => <NoteCard key={n.id} n={n} />)}
                            </Section>
                        )}
                        {classWork.length > 0 && (
                            <Section id="trabajo" title="Trabajo realizado en tus clases" hint="Lo que se hizo en cada clase.">
                                {classWork.map((b) => (
                                    <Card key={b.id} shadow="none" className="w-full bg-content1">
                                        <CardBody className="gap-2 p-4">
                                            <div className="flex flex-wrap items-center justify-between gap-2">
                                                <p className="flex items-center gap-2 text-sm font-semibold">
                                                    <AcademicCapIcon className="h-4 w-4 text-default-500" aria-hidden="true" />
                                                    Clase de {b.class.sport.name}
                                                </p>
                                                <p className="text-xs text-default-500">
                                                    {formatDateAr(b.class.start)} · {formatTimeAr(b.class.start)} a {formatTimeAr(b.class.end)}
                                                </p>
                                            </div>
                                            <p className="text-xs text-default-500">
                                                con <Link href={`/entrenadores/${b.class.trainer.id}`} className="text-primary">{b.class.trainer.firstName} {b.class.trainer.lastName}</Link>
                                            </p>
                                            <p className="whitespace-pre-wrap break-words text-sm">{b.class.workDone}</p>
                                        </CardBody>
                                    </Card>
                                ))}
                            </Section>
                        )}
                    </>
                )}
            </main>
        </div>
    );
}
