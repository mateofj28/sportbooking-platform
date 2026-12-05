"use client";

// Gestión de una escuela por sus miembros (spec escuela-futbol).
import { use } from "react";
import { SchoolManager } from "@/components/school/school-manager";
import { useMySchools } from "@/hooks/use-schools";

export default function SchoolPanelPage({ params }: { params: Promise<{ id: string }> }) {
    const { id } = use(params);
    const { data: schools } = useMySchools();
    const many = (schools?.length ?? 0) > 1;
    return <SchoolManager schoolId={id} backHref={many ? "/dashboard/school" : "/inicio"} backLabel={many ? "Mis escuelas" : "Vista de cliente"} />;
}
