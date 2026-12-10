"use client";

// "Mis escuelas" (vista de cliente): invitaciones para ser administrador o profesor de una escuela
// (aceptar / rechazar, F4) y las escuelas donde ya es miembro, con el acceso a su panel.
import { Avatar, Button, Card, CardBody, Chip, Spinner } from "@heroui/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Navbar } from "@/components/layout/navbar";
import { useAnswerSchoolInvitation, useMySchoolInvitations, useMySchools } from "@/hooks/use-schools";
import { formatDateShortAr } from "@/lib/datetime";
import { MEMBER_KIND_LABEL, SCHOOL_STATUS_META } from "@/lib/schools";
import { useAuthStore } from "@/stores/auth-store";
import { useToastStore } from "@/stores/toast-store";

export default function MySchoolsPage() {
    const router = useRouter();
    const { isAuthenticated, isHydrated } = useAuthStore();
    const addToast = useToastStore((x) => x.addToast);
    const { data: invites, isLoading: loadingInvites } = useMySchoolInvitations();
    const { data: schools, isLoading: loadingSchools } = useMySchools();
    const answer = useAnswerSchoolInvitation();

    useEffect(() => { if (isHydrated && !isAuthenticated) router.replace("/login"); }, [isHydrated, isAuthenticated, router]);

    const onAnswer = (id: string, accept: boolean, name: string) => answer.mutate({ id, accept }, {
        onSuccess: () => addToast(accept ? `Ya sos parte de ${name}. Entrá desde "Mi escuela".` : "Invitación rechazada"),
        onError: (e) => addToast(e.message),
    });

    return (
        <div className="flex min-h-screen flex-col">
            <Navbar />
            <main className="mx-auto w-full max-w-3xl flex-1 space-y-8 px-4 py-6 sm:px-6 sm:py-8">
                <div>
                    <p className="text-xs font-medium text-default-500">Escuela de fútbol</p>
                    <h1 className="text-2xl font-bold">Escuelas donde trabajo</h1>
                    <p className="mt-1 text-sm text-default-500">Escuelas de fútbol donde sos administrador o profesor.</p>
                </div>

                <section aria-labelledby="invitaciones" className="space-y-3">
                    <h2 id="invitaciones" className="text-lg font-semibold">Invitaciones</h2>
                    {loadingInvites ? <Spinner size="sm" /> : (invites ?? []).length === 0 ? (
                        <p className="text-sm text-default-500">No tenés invitaciones pendientes.</p>
                    ) : invites!.map((i) => (
                        <Card key={i.id} shadow="none" className="border-primary/40 bg-content1">
                            <CardBody className="gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                                <div className="flex items-center gap-3">
                                    <Avatar src={i.logoUrl ?? undefined} name={i.schoolName} radius="lg" />
                                    <div>
                                        <p className="font-semibold">{i.schoolName}</p>
                                        <p className="text-xs text-default-500">
                                            Te invitan como <strong>{MEMBER_KIND_LABEL[i.kind].toLowerCase()}</strong>
                                            {i.invitedBy && ` · ${i.invitedBy}`} · {formatDateShortAr(i.createdAt)}
                                        </p>
                                    </div>
                                </div>
                                <div className="flex gap-2">
                                    <Button variant="bordered" isDisabled={answer.isPending} onPress={() => onAnswer(i.id, false, i.schoolName)}>Rechazar</Button>
                                    <Button color="primary" isLoading={answer.isPending} onPress={() => onAnswer(i.id, true, i.schoolName)}>Aceptar</Button>
                                </div>
                            </CardBody>
                        </Card>
                    ))}
                </section>

                <section aria-labelledby="escuelas" className="space-y-3">
                    <h2 id="escuelas" className="text-lg font-semibold">Mis escuelas</h2>
                    {loadingSchools ? <Spinner size="sm" /> : (schools ?? []).length === 0 ? (
                        <p className="text-sm text-default-500">Todavía no sos miembro de ninguna escuela.</p>
                    ) : schools!.map((s) => (
                        <Card key={s.schoolId} as={Link} href={`/dashboard/school/${s.schoolId}`} shadow="none" className="bg-content1">
                            <CardBody className="flex-row items-center justify-between gap-3 p-4">
                                <div className="flex min-w-0 items-center gap-3">
                                    <Avatar src={s.logoUrl ?? undefined} name={s.name} radius="lg" />
                                    <div className="min-w-0">
                                        <p className="truncate font-semibold">{s.name}</p>
                                        <div className="mt-1 flex gap-1">
                                            <Chip size="sm" variant="flat">{MEMBER_KIND_LABEL[s.kind]}</Chip>
                                            <Chip size="sm" variant="flat" color={SCHOOL_STATUS_META[s.status].color}>{SCHOOL_STATUS_META[s.status].label}</Chip>
                                        </div>
                                    </div>
                                </div>
                                <span className="shrink-0 text-sm font-medium text-primary">Abrir →</span>
                            </CardBody>
                        </Card>
                    ))}
                </section>
            </main>
        </div>
    );
}
