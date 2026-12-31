// ============================================================
// lib/navigation.ts
// ÚNICA lista de secciones de la vista de cliente. La leen:
//   - celular: el drawer lateral (components/layout/mobile-drawer.tsx; primero las de `tab`, después las de `group`);
//   - computadora: el menú del avatar (las de `group`, más Mis Reservas y Mi billetera).
//
// Para sumar una sección (ej. "Escuela de fútbol"): poner su `href` y `available: true`.
// Aparece sola en el drawer (celular) y en el menú del avatar (computadora).
// Las que tienen `available: false` todavía no existen y no se muestran.
//
// Solo van secciones de la VISTA DE CLIENTE (lo que hace cualquier usuario: reservar, pagar, su perfil).
// Lo de gestión (notificaciones del negocio, estadísticas del complejo, etc.) va en el panel
// (/dashboard, menú lateral), aunque el usuario sea admin: el contexto lo define la ruta (negocio.md).
// ============================================================

import {
    AcademicCapIcon, BellIcon, CalendarIcon, ChartBarIcon, ChatBubbleBottomCenterTextIcon, FireIcon, FlagIcon, UserGroupIcon, HomeIcon, MapPinIcon, UserIcon, WalletIcon,
} from "@heroicons/react/24/outline";
import {
    CalendarIcon as CalendarSolid, HomeIcon as HomeSolid, MapPinIcon as MapPinSolid, WalletIcon as WalletSolid,
} from "@heroicons/react/24/solid";
import type { IconComponent } from "@/lib/icon-type";

export type NavRole = "CLIENT" | "ADMIN" | "VENUE_ADMIN" | "TRAINER";
export type NavGroupKey = "account" | "activity" | "school";

export interface NavSection {
    key: string;
    label: string;
    href: string;
    icon: IconComponent;
    /** Ícono relleno para la sección actual (pestañas de la barra de abajo). */
    activeIcon?: IconComponent;
    /** Va en la barra de abajo del celular (máximo 4: la quinta es "Más"). */
    tab?: boolean;
    /** Grupo dentro de "Más" (celular) y del menú del avatar (computadora). */
    group?: NavGroupKey;
    /** Quién la ve. Sin valor: todos los usuarios con sesión. */
    roles?: NavRole[];
    /** false = todavía no existe: no se muestra en ningún menú. */
    available: boolean;
    /** Rutas que cuentan como esta sección (por defecto, href y sus subrutas). */
    match?: (path: string) => boolean;
    /** Solo se muestra si el usuario tiene eso (ej. "schools": es miembro o tiene invitaciones). */
    onlyWith?: keyof NavContext;
    /** Punto azul (sin número) cuando el usuario tiene eso pendiente (ej. cuotas por pagar). */
    dot?: keyof NavContext;
}

export const NAV_GROUPS: { key: NavGroupKey; label: string }[] = [
    { key: "account", label: "Mi cuenta" },
    { key: "activity", label: "Actividad" },
    // Todo lo de escuelas junto, bajo su propio título, para que se entienda que es de esa categoría
    { key: "school", label: "Escuela de fútbol" },
];

export const NAV_SECTIONS: NavSection[] = [
    // Barra de abajo (celular)
    { key: "inicio", label: "Inicio", href: "/inicio", icon: HomeIcon, activeIcon: HomeSolid, tab: true, available: true, match: (p) => p === "/inicio" },
    { key: "canchas", label: "Canchas", href: "/facilities", icon: MapPinIcon, activeIcon: MapPinSolid, tab: true, available: true },
    { key: "reservas", label: "Mis reservas", href: "/bookings", icon: CalendarIcon, activeIcon: CalendarSolid, tab: true, available: true, dot: "invitations" },
    { key: "billetera", label: "Billetera", href: "/wallet", icon: WalletIcon, activeIcon: WalletSolid, tab: true, available: true },

    // "Más" -> Mi cuenta
    { key: "perfil", label: "Mi Perfil", href: "/profile", icon: UserIcon, group: "account", available: true },
    // Notificaciones del cliente: todavía no existen. Las de los admins son de la gestión del negocio
    // y viven en el panel (/dashboard/notifications, menú lateral y campana), no en la vista de cliente.
    { key: "notificaciones", label: "Notificaciones", href: "/notificaciones", icon: BellIcon, group: "account", available: false },

    // "Más" -> Actividad (las que no existen todavía: poner href y available: true cuando estén)
    { key: "estadisticas", label: "Estadísticas", href: "/estadisticas", icon: ChartBarIcon, group: "activity", available: true },
    // Lo que los entrenadores dejan al alumno: observaciones, actividades y trabajo de cada clase (punto azul si hay nuevas)
    { key: "observaciones", label: "Observaciones", href: "/observaciones", icon: ChatBubbleBottomCenterTextIcon, group: "activity", available: true, dot: "trainerNotes" },
    // Clases con entrenadores (spec entrenadores, E21: antes "Entrenamientos")
    { key: "entrenadores", label: "Entrenadores", href: "/entrenadores", icon: FireIcon, group: "activity", available: true },
    // Grupo "Escuela de fútbol" (spec escuela-futbol)
    // Buscador y perfil público de las escuelas
    { key: "escuela", label: "Buscar escuelas", href: "/escuelas", icon: AcademicCapIcon, group: "school", available: true },
    // Hijos del adulto responsable y sus inscripciones (la ruta sigue siendo /mis-alumnos: la usan los emails)
    { key: "mis-alumnos", label: "Mis hijos", href: "/mis-alumnos", icon: UserGroupIcon, group: "school", available: true, dot: "schoolDue" },
    // Escuelas donde soy administrador o profesor, e invitaciones pendientes. Solo si tiene alguna.
    { key: "mis-escuelas", label: "Escuelas donde trabajo", href: "/mis-escuelas", icon: FlagIcon, group: "school", available: true, onlyWith: "schools" },
];

/** Datos del usuario que habilitan secciones condicionales (onlyWith). */
export interface NavContext { schools?: boolean; schoolDue?: boolean; trainerNotes?: boolean; invitations?: boolean }

/** Desde cuántas opciones la hoja "Más" muestra un buscador. */
export const MORE_SEARCH_FROM = 9;

function visibleFor(s: NavSection, role: string | undefined, ctx: NavContext = {}): boolean {
    return s.available && (!s.roles || s.roles.includes((role ?? "CLIENT") as NavRole))
        && (!s.onlyWith || !!ctx[s.onlyWith]);
}

/** ¿La ruta actual pertenece a esta sección? */
export function isSectionActive(s: NavSection, path: string): boolean {
    return s.match ? s.match(path) : path === s.href || path.startsWith(s.href + "/");
}

/** Pestañas de la barra de abajo (sin "Más"). */
export function tabSections(role: string | undefined): NavSection[] {
    return NAV_SECTIONS.filter((s) => s.tab && visibleFor(s, role));
}

/** Secciones de "Más" / menú del avatar, agrupadas y sin grupos vacíos. */
export function groupedSections(role: string | undefined, ctx: NavContext = {}): { key: NavGroupKey; label: string; items: NavSection[] }[] {
    return NAV_GROUPS
        .map((g) => ({ ...g, items: NAV_SECTIONS.filter((s) => s.group === g.key && visibleFor(s, role, ctx)) }))
        .filter((g) => g.items.length > 0);
}
