"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Spinner } from "@heroui/react";
import { AdminSidebar, canOpenPanelRoute, panelHome } from "@/components/layout/admin-sidebar";
import { Navbar } from "@/components/layout/navbar";
import { useAuthStore } from "@/stores/auth-store";
import { usePanelAccess } from "@/hooks/use-panel-access";

export default function DashboardLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    const router = useRouter();
    const pathname = usePathname() ?? "/dashboard";
    const { isAuthenticated, isHydrated } = useAuthStore();
    // Panel por rol (admins, entrenador) o por ser miembro de una escuela (hooks/use-panel-access.ts)
    const { roles, hasPanel, loading } = usePanelAccess();
    // Cada uno entra solo a sus pantallas (la autorización real está en la base)
    const allowed = hasPanel && canOpenPanelRoute(roles, pathname);
    const ready = isHydrated && !(isAuthenticated && loading);

    useEffect(() => {
        if (!ready) return;
        if (!isAuthenticated || !hasPanel) router.replace("/login");
        else if (!allowed) router.replace(panelHome(roles));
    }, [ready, isAuthenticated, hasPanel, allowed, roles, router]);

    if (!ready || (isAuthenticated && hasPanel && !allowed)) {
        return (
            <div className="flex min-h-screen items-center justify-center">
                <Spinner size="lg" />
            </div>
        );
    }

    if (!isAuthenticated || !hasPanel) {
        return null;
    }

    return (
        // Menú lateral a toda la altura; a su derecha, la barra de la cuenta y el contenido
        <div className="flex h-screen overflow-hidden">
            <AdminSidebar />
            <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
                <Navbar />
                <main className="flex-1 overflow-y-auto overflow-x-hidden bg-default-50 p-6 lg:p-8">
                    {children}
                </main>
            </div>
        </div>
    );
}
