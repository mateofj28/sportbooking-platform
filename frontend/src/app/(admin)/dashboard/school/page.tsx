"use client";

// "Mi escuela": escuelas donde el usuario es administrador o profesor. Con una sola, entra directo.
import { Avatar, Card, CardBody, Chip, Spinner } from "@heroui/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useMySchools } from "@/hooks/use-schools";
import { MEMBER_KIND_LABEL, SCHOOL_STATUS_META } from "@/lib/schools";

export default function MySchoolsPanelPage() {
    const router = useRouter();
    const { data: schools, isLoading } = useMySchools();

    useEffect(() => {
        if (schools?.length === 1) router.replace(`/dashboard/school/${schools[0].schoolId}`);
    }, [schools, router]);

    if (isLoading || schools?.length === 1) return <div className="flex justify-center py-12"><Spinner size="lg" /></div>;

    return (
        <div className="space-y-6">
            <div>
                <h1 className="text-2xl font-bold">Mis escuelas</h1>
                <p className="mt-1 text-sm text-default-500">Escuelas de fútbol donde sos administrador o profesor.</p>
            </div>
            {(schools ?? []).length === 0 ? (
                <p className="text-sm text-default-500">Todavía no sos miembro de ninguna escuela.</p>
            ) : (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {schools!.map((s) => (
                        <Card key={s.schoolId} as={Link} href={`/dashboard/school/${s.schoolId}`} shadow="none" className="bg-content1">
                            <CardBody className="flex-row items-center gap-3 p-4">
                                <Avatar src={s.logoUrl ?? undefined} name={s.name} radius="lg" />
                                <div className="min-w-0">
                                    <p className="truncate font-semibold">{s.name}</p>
                                    <div className="mt-1 flex gap-1">
                                        <Chip size="sm" variant="flat">{MEMBER_KIND_LABEL[s.kind]}</Chip>
                                        <Chip size="sm" variant="flat" color={SCHOOL_STATUS_META[s.status].color}>{SCHOOL_STATUS_META[s.status].label}</Chip>
                                    </div>
                                </div>
                            </CardBody>
                        </Card>
                    ))}
                </div>
            )}
        </div>
    );
}
