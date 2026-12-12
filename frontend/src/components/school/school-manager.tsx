"use client";

// ============================================================
// components/school/school-manager.tsx
// Gestión de una escuela de fútbol (spec escuela-futbol, Etapa 1). La usan el administrador de la
// escuela (/dashboard/school/[id]) y el admin general (/dashboard/schools/[id]).
// El profesor la ve en solo lectura. La base valida cada permiso.
// ============================================================

import { Avatar, Button, Card, CardBody, Chip, Spinner, Tab, Tabs } from "@heroui/react";
import Link from "next/link";
import { ArrowLeftIcon, ExclamationTriangleIcon } from "@heroicons/react/24/outline";
import { useEffect, useState } from "react";
import { useMarkApplicationsSeen, useMySchools, useSchoolPanel, useSetSchoolPublished } from "@/hooks/use-schools";
import { SCHOOL_STATUS_META } from "@/lib/schools";
import { useToastStore } from "@/stores/toast-store";
import { useAuthStore } from "@/stores/auth-store";
import { SchoolProfileTab } from "./profile-tab";
import { SchoolDivisionsTab } from "./divisions-tab";
import { SchoolTeachersTab } from "./teachers-tab";
import { SchoolMembersTab } from "./members-tab";
import { SchoolQuestionsTab } from "./questions-tab";
import { SchoolAdminTab } from "./admin-tab";
import { SchoolApplicationsTab } from "./applications-tab";
import { SchoolStudentsTab } from "./students-tab";
import { SchoolClassesTab } from "./classes-tab";
import { SchoolWalletTab } from "./wallet-tab";
import { SchoolStatsView } from "./school-stats";

export function SchoolManager({ schoolId, backHref, backLabel }: { schoolId: string; backHref: string; backLabel: string }) {
    const { data: s, isLoading, error } = useSchoolPanel(schoolId);
    const publish = useSetSchoolPublished();
    const addToast = useToastStore((x) => x.addToast);
    // Pestaña inicial desde la URL (?tab=applications abre Postulaciones, ej. desde una notificación)
    const [tab, setTab] = useState("classes");
    useEffect(() => {
        const t = new URLSearchParams(window.location.search).get("tab");
        if (t) setTab(t);
    }, [schoolId]);
    // Postulaciones NUEVAS (no vistas) de esta escuela: al abrir la pestaña dejan de serlo y el número se va
    const { data: mine } = useMySchools();
    const pending = mine?.find((x) => x.schoolId === schoolId)?.pendingApplications ?? 0;
    // Miembros nuevos: los que se sumaron después de la última vez que este usuario abrió "Miembros"
    // (se guarda en este navegador). La primera vez cuenta desde que él mismo se sumó a la escuela.
    const userId = useAuthStore((x) => x.user?.id);
    const seenKey = userId ? `school-members-seen:${userId}:${schoolId}` : null;
    const [membersSeenAt, setMembersSeenAt] = useState<string | null>(null);
    useEffect(() => { setMembersSeenAt(seenKey ? localStorage.getItem(seenKey) : null); }, [seenKey]);
    const myJoin = s?.members.find((m) => m.userId === userId)?.createdAt ?? null;
    const membersBaseline = membersSeenAt ?? myJoin;
    const newMembers = !s || !membersBaseline ? 0
        : s.members.filter((m) => m.userId !== userId && m.createdAt > membersBaseline).length;
    const hasPanel = !!s;
    // Se marca como visto UNA vez por apertura de la pestaña (no en cada render: si no, se repite sin fin)
    useEffect(() => {
        if (!seenKey || !hasPanel) return;
        // El admin general (no es miembro) arranca sin pendientes; al abrir la pestaña se marca todo como visto
        if (tab === "members" || (!localStorage.getItem(seenKey) && !myJoin)) {
            const now = new Date().toISOString();
            localStorage.setItem(seenKey, now);
            setMembersSeenAt(now);
        }
    }, [tab, seenKey, hasPanel, myJoin]);
    const markSeen = useMarkApplicationsSeen();
    const { mutate: markSeenMutate } = markSeen;
    useEffect(() => {
        if (tab === "applications" && pending > 0) markSeenMutate(schoolId);
    }, [tab, pending, schoolId, markSeenMutate]);

    if (isLoading) return <div className="flex justify-center py-12"><Spinner size="lg" /></div>;
    if (error || !s) {
        return (
            <div className="space-y-3">
                <p className="text-sm text-danger">{error?.message || "No encontramos esta escuela."}</p>
                <Button as={Link} href={backHref} variant="bordered">{backLabel}</Button>
            </div>
        );
    }

    const canEdit = s.isPlatformAdmin || s.myKind === "ADMIN";
    // Asistencia, actividad y observaciones: también los profesores con usuario (F5)
    const canTrack = canEdit || s.myKind === "TEACHER";
    const meta = SCHOOL_STATUS_META[s.status];
    const onPublish = (p: boolean) => publish.mutate({ schoolId: s.schoolId, publish: p }, {
        onSuccess: () => addToast(p ? "Escuela publicada: los clientes ya la ven" : "Escuela oculta para los clientes"),
        onError: (e) => addToast(e.message),
    });

    return (
        <div className="space-y-6">
            <Button as={Link} href={backHref} variant="light" size="sm" startContent={<ArrowLeftIcon className="h-4 w-4" />}>
                {backLabel}
            </Button>

            <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex min-w-0 items-center gap-4">
                    <Avatar src={s.logoUrl ?? undefined} name={s.name} className="h-16 w-16 shrink-0" radius="lg" />
                    <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                            <h1 className="text-2xl font-bold">{s.name}</h1>
                            <Chip size="sm" variant="flat" color={meta.color}>{meta.label}</Chip>
                        </div>
                        <p className="text-sm text-default-500">
                            {s.sportName} · {s.divisions.filter((d) => d.isActive).length} divisiones · {s.members.length} miembros
                            {!canEdit && " · Ves la escuela como profesor"}
                        </p>
                    </div>
                </div>
                {canEdit && s.status !== "SUSPENDED" && (
                    s.status === "PUBLISHED"
                        ? <Button variant="bordered" isLoading={publish.isPending} onPress={() => onPublish(false)}>Ocultar</Button>
                        : <Button color="primary" isLoading={publish.isPending} isDisabled={s.publishProblems.length > 0} onPress={() => onPublish(true)}>Publicar</Button>
                )}
            </div>

            {s.status === "SUSPENDED" && (
                <Card shadow="none" className="border-danger-200 bg-danger-50">
                    <CardBody className="flex-row items-start gap-3 text-sm">
                        <ExclamationTriangleIcon className="h-5 w-5 shrink-0 text-danger" aria-hidden="true" />
                        <div>
                            <p className="font-semibold text-danger!">La administración suspendió esta escuela</p>
                            {s.suspendedReason && <p className="mt-0.5">Motivo: {s.suspendedReason}</p>}
                        </div>
                    </CardBody>
                </Card>
            )}
            {canEdit && s.status === "DRAFT" && s.publishProblems.length > 0 && (
                <Card shadow="none" className="border-warning/40">
                    <CardBody className="text-sm">
                        <p className="font-semibold">Para publicarla falta:</p>
                        <ul className="mt-1 list-disc pl-5 text-default-600">{s.publishProblems.map((p) => <li key={p}>{p}</li>)}</ul>
                    </CardBody>
                </Card>
            )}

            <Tabs aria-label="Secciones de la escuela" variant="underlined" destroyInactiveTabPanel={false}
                selectedKey={tab} onSelectionChange={(k) => setTab(String(k))}>
                <Tab key="classes" title="Clases"><SchoolClassesTab school={s} canAdmin={canEdit} /></Tab>
                <Tab key="applications" title={<TabLabel label="Postulaciones" count={pending} noun={["nueva", "nuevas"]} />}><SchoolApplicationsTab school={s} canEdit={canEdit} /></Tab>
                <Tab key="students" title="Alumnos"><SchoolStudentsTab school={s} canEdit={canEdit} canTrack={canTrack} /></Tab>
                <Tab key="divisions" title="Divisiones"><SchoolDivisionsTab school={s} canEdit={canEdit} /></Tab>
                <Tab key="teachers" title="Profesores"><SchoolTeachersTab school={s} canEdit={canEdit} /></Tab>
                <Tab key="members" title={<TabLabel label="Miembros" count={newMembers} noun={["nuevo", "nuevos"]} />}><SchoolMembersTab school={s} canEdit={canEdit} /></Tab>
                <Tab key="profile" title="Perfil"><SchoolProfileTab school={s} canEdit={canEdit} /></Tab>
                <Tab key="questions" title="Preguntas"><SchoolQuestionsTab school={s} canEdit={canEdit} /></Tab>
                {canEdit && <Tab key="wallet" title="Billetera"><SchoolWalletTab schoolId={s.schoolId} isPlatformAdmin={s.isPlatformAdmin} /></Tab>}
                {canEdit && <Tab key="stats" title="Estadísticas"><div className="pt-2"><SchoolStatsView schoolId={s.schoolId} /></div></Tab>}
                {s.isPlatformAdmin && <Tab key="admin" title="Administración"><SchoolAdminTab school={s} /></Tab>}
            </Tabs>
        </div>
    );
}

/** Nombre de una pestaña con el contador de cosas nuevas (badge azul con número). Sin nuevas, solo el nombre. */
function TabLabel({ label, count, noun }: { label: string; count: number; noun: [string, string] }) {
    return (
        <span className="flex items-center gap-1.5">
            {label}
            {count > 0 && (
                <span className="min-w-5 rounded-full bg-primary px-1.5 text-center text-xs font-semibold text-white"
                    aria-label={`${count} ${count === 1 ? noun[0] : noun[1]}`}>{count > 99 ? "99+" : count}</span>
            )}
        </span>
    );
}
