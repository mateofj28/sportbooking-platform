"use client";

// ============================================================
// components/layout/mobile-drawer.tsx
// Menú lateral de la vista de cliente en celular (< 640 px), estilo Facebook:
// un botón arriba a la izquierda lo abre y se despliega desde el borde izquierdo.
// Reemplaza a la barra de abajo. Lista todas las secciones de lib/navigation.ts
// (las `tab` y las de grupo), el tema, el panel de administración (admins) y cerrar sesión.
// Con muchas opciones (MORE_SEARCH_FROM) muestra un buscador.
// La monta el Navbar (fuera del panel y con sesión).
// ============================================================

import { useMemo, useState } from "react";
import NextLink from "next/link";
import { usePathname } from "next/navigation";
import { Drawer, DrawerBody, DrawerContent, Input } from "@heroui/react";
import {
    ArrowRightStartOnRectangleIcon, CheckIcon, MagnifyingGlassIcon, MoonIcon, Squares2X2Icon, SunIcon,
} from "@heroicons/react/24/outline";
import { useAuthStore } from "@/stores/auth-store";
import { useAuth } from "@/hooks/use-auth";
import { useTheme } from "@/hooks/use-theme";
import { usePanelAccess } from "@/hooks/use-panel-access";
import { useMyTrainerNotesUnseen } from "@/hooks/use-classes";
import { useInvitationsUnseen } from "@/hooks/use-invitations";
import { useMySchoolAlerts, useMySchoolInvitations } from "@/hooks/use-schools";
import { groupedSections, isSectionActive, MORE_SEARCH_FROM, tabSections, type NavContext, type NavSection } from "@/lib/navigation";

interface Props {
    isOpen: boolean;
    onClose: () => void;
}

export function MobileDrawer({ isOpen, onClose }: Props) {
    const pathname = usePathname() ?? "";
    const user = useAuthStore((s) => s.user);
    const { logout } = useAuth();
    const { isDark, toggleTheme } = useTheme();
    const [query, setQuery] = useState("");
    // Panel por rol o por ser miembro de una escuela (hooks/use-panel-access.ts)
    const { hasPanel: isAdminUser, panelLabel, isSchoolMember } = usePanelAccess();
    const { data: schoolInvites } = useMySchoolInvitations();
    const { data: schoolAlerts } = useMySchoolAlerts();
    const { data: unseenNotes } = useMyTrainerNotesUnseen();
    const { data: unseenInvitations } = useInvitationsUnseen();
    const hasSchools = isSchoolMember || (schoolInvites?.length ?? 0) > 0;
    const navCtx: NavContext = { schools: hasSchools, schoolDue: !!schoolAlerts && schoolAlerts.due + schoolAlerts.overdue + (schoolAlerts.news ?? 0) > 0, trainerNotes: (unseenNotes ?? 0) > 0, invitations: !!unseenInvitations };

    // Primero lo principal (antes la barra de abajo) y después los grupos
    const groups = useMemo(() => {
        const main = tabSections(user?.role);
        const rest = groupedSections(user?.role, { schools: hasSchools });   // el punto azul se lee de navCtx al dibujar
        return [
            ...(main.length ? [{ key: "main", label: "", items: main }] : []),
            ...rest,
        ] as { key: string; label: string; items: NavSection[] }[];
    }, [user?.role, hasSchools]);
    const total = groups.reduce((n, g) => n + g.items.length, 0);
    const showSearch = total >= MORE_SEARCH_FROM;

    // Búsqueda sin mayúsculas ni acentos
    const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
    const q = norm(query);
    const visibleGroups = q
        ? groups.map((g) => ({ ...g, items: g.items.filter((s) => norm(s.label).includes(q)) })).filter((g) => g.items.length > 0)
        : groups;

    const close = () => { setQuery(""); onClose(); };
    const row = "flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm text-foreground hover:bg-default-100";
    const themeBtn = (active: boolean) =>
        `flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm ${active ? "border-primary text-primary" : "border-divider text-foreground"}`;

    return (
        <Drawer
            isOpen={isOpen}
            onClose={close}
            placement="left"
            size="xs"
            scrollBehavior="inside"
            classNames={{ base: "sm:hidden max-w-[300px]" }}
        >
            <DrawerContent>
                <DrawerBody className="gap-1 px-3 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-5">
                    <div className="px-3 pb-2 pr-8">
                        <p className="text-base font-semibold">{user?.firstName} {user?.lastName}</p>
                        <p className="truncate text-xs text-default-500">{user?.email}</p>
                    </div>

                    {showSearch && (
                        <Input
                            type="search"
                            aria-label="Buscar en el menú"
                            placeholder="Buscar en el menú…"
                            size="sm"
                            variant="bordered"
                            className="pb-2"
                            value={query}
                            onValueChange={setQuery}
                            startContent={<MagnifyingGlassIcon className="h-4 w-4 text-default-400" aria-hidden="true" />}
                        />
                    )}

                    <nav aria-label="Navegación principal">
                        {visibleGroups.map((g) => (
                            <section key={g.key} aria-label={g.label || "Principal"} className="pb-2">
                                {g.label && <p className="px-3 pb-1 pt-2 text-xs font-medium text-default-500">{g.label}</p>}
                                <ul className="flex flex-col gap-0.5">
                                    {g.items.map((s) => {
                                        const active = isSectionActive(s, pathname);
                                        const Icon = active && s.activeIcon ? s.activeIcon : s.icon;
                                        return (
                                            <li key={s.key}>
                                                <NextLink
                                                    href={s.href}
                                                    onClick={close}
                                                    aria-current={active ? "page" : undefined}
                                                    className={`flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium ${active ? "bg-primary/10 text-primary" : "text-foreground hover:bg-default-100"}`}
                                                >
                                                    <Icon className="h-6 w-6 flex-shrink-0" aria-hidden="true" />
                                                    <span className="leading-tight">{s.label}</span>
                                                    {s.dot && navCtx[s.dot] && (
                                                        <span className="ml-auto h-2 w-2 shrink-0 rounded-full bg-primary" role="status" aria-label={s.dot === "invitations" ? "Tenés una invitación nueva" : "Tenés algo pendiente"} />
                                                    )}
                                                </NextLink>
                                            </li>
                                        );
                                    })}
                                </ul>
                            </section>
                        ))}
                    </nav>
                    {q && visibleGroups.length === 0 && (
                        <p className="px-3 py-4 text-center text-sm text-default-500">Ninguna opción coincide con la búsqueda</p>
                    )}

                    <div className="border-t border-divider pt-3" role="group" aria-label="Tema">
                        <p className="px-3 pb-2 text-xs font-medium text-default-500">Ajustes</p>
                        <div className="grid grid-cols-2 gap-2">
                            <button type="button" onClick={() => { if (isDark) toggleTheme(); }} aria-pressed={!isDark} className={themeBtn(!isDark)}>
                                <SunIcon className="h-4 w-4" aria-hidden="true" /> Claro
                                {!isDark && <CheckIcon className="h-4 w-4" aria-hidden="true" />}
                            </button>
                            <button type="button" onClick={() => { if (!isDark) toggleTheme(); }} aria-pressed={isDark} className={themeBtn(isDark)}>
                                <MoonIcon className="h-4 w-4" aria-hidden="true" /> Oscuro
                                {isDark && <CheckIcon className="h-4 w-4" aria-hidden="true" />}
                            </button>
                        </div>
                    </div>

                    <div className="mt-3 border-t border-divider pt-2">
                        {isAdminUser && (
                            <NextLink href="/dashboard" onClick={close} className={row}>
                                <Squares2X2Icon className="h-5 w-5 text-default-500" aria-hidden="true" /> {panelLabel}
                            </NextLink>
                        )}
                        <button type="button" onClick={() => { close(); logout(); }} className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm text-danger hover:bg-danger/10">
                            <ArrowRightStartOnRectangleIcon className="h-5 w-5" aria-hidden="true" /> Cerrar sesión
                        </button>
                    </div>
                </DrawerBody>
            </DrawerContent>
        </Drawer>
    );
}
