"use client";

// Detalle de una escuela para el admin general (todo lo de la escuela + pestaña Administración).
import { use } from "react";
import { SchoolManager } from "@/components/school/school-manager";

export default function AdminSchoolDetailPage({ params }: { params: Promise<{ id: string }> }) {
    const { id } = use(params);
    return <SchoolManager schoolId={id} backHref="/dashboard/schools" backLabel="Escuelas" />;
}
