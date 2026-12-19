"use client";

import { Link, Button } from "@heroui/react";
import { usePathname } from "next/navigation";
import { useAuth } from "@/hooks/use-auth";
import { useAuthStore } from "@/stores/auth-store";
import { usePanelAccess, type PanelRole } from "@/hooks/use-panel-access";
import { AcademicCapIcon, ArrowLeftIcon, ArrowRightStartOnRectangleIcon, BellIcon, BuildingLibraryIcon, CalendarDaysIcon, CalendarIcon, ChartBarIcon, CircleStackIcon, ClockIcon, CurrencyDollarIcon, FlagIcon, MapPinIcon, MegaphoneIcon, NoSymbolIcon, QuestionMarkCircleIcon, Squares2X2Icon, TrophyIcon, UserIcon, UsersIcon, WalletIcon, XMarkIcon } from "@heroicons/react/24/outline";
import { useEffect } from "react";
import { useSidebarStore } from "@/stores/sidebar-store";

// SCHOOL = miembro de alguna escuela de fútbol (no es un rol, ver hooks/use-panel-access.ts)
type Role = PanelRole;
const ADMINS: Role[] = ["ADMIN", "VENUE_ADMIN"];

// Cada ítem dice explícitamente qué roles lo ven: un rol nuevo no ve nada por defecto.
// Exportado: el layout del panel lo usa para no dejar entrar a un rol a una página que no es suya.
export const PANEL_MENU: { href: string; label: string; icon: typeof Squares2X2Icon; roles: Role[] }[] = [
    { href: "/dashboard", label: "Dashboard", icon: Squares2X2Icon, roles: ["ADMIN", "VENUE_ADMIN", "TRAINER"] },
    // Billetera de créditos (spec billetera-créditos): justo después del Dashboard
    { href: "/dashboard/wallet", label: "Billetera", icon: WalletIcon, roles: ["VENUE_ADMIN"] },
    { href: "/dashboard/points", label: "Créditos", icon: CircleStackIcon, roles: ["ADMIN"] },
    { href: "/dashboard/balances", label: "Balances", icon: BuildingLibraryIcon, roles: ["ADMIN"] },
    { href: "/dashboard/bookings", label: "Reservas", icon: CalendarIcon, roles: ADMINS },
    { href: "/dashboard/statistics", label: "Estadísticas", icon: ChartBarIcon, roles: ADMINS },
    { href: "/dashboard/facilities", label: "Instalaciones", icon: MapPinIcon, roles: ADMINS },
    { href: "/dashboard/venues", label: "Complejos", icon: MapPinIcon, roles: ["ADMIN"] },
    { href: "/dashboard/schedules", label: "Horarios", icon: ClockIcon, roles: ADMINS },
    { href: "/dashboard/pricing", label: "Precios", icon: CurrencyDollarIcon, roles: ADMINS },
    { href: "/dashboard/blocked-slots", label: "Bloqueos", icon: NoSymbolIcon, roles: ADMINS },
    { href: "/dashboard/trainers", label: "Entrenadores", icon: AcademicCapIcon, roles: ["ADMIN"] },
    { href: "/dashboard/schools", label: "Escuelas", icon: FlagIcon, roles: ["ADMIN"] },
    { href: "/dashboard/classes", label: "Clases", icon: CalendarDaysIcon, roles: ["ADMIN"] },
    { href: "/dashboard/users", label: "Usuarios", icon: UsersIcon, roles: ["ADMIN"] },
    { href: "/dashboard/sports", label: "Deportes", icon: TrophyIcon, roles: ["ADMIN"] },
    { href: "/dashboard/advertising", label: "Publicidad", icon: MegaphoneIcon, roles: ["ADMIN"] },
    // Entrenador (spec entrenadores)
    { href: "/dashboard/trainer/classes", label: "Mis clases", icon: CalendarDaysIcon, roles: ["TRAINER"] },
    { href: "/dashboard/trainer/students", label: "Alumnos", icon: UsersIcon, roles: ["TRAINER"] },
    { href: "/dashboard/trainer/availability", label: "Disponibilidad", icon: ClockIcon, roles: ["TRAINER"] },
    { href: "/dashboard/trainer/blocks", label: "Bloqueos", icon: NoSymbolIcon, roles: ["TRAINER"] },
    { href: "/dashboard/trainer/profile", label: "Mi perfil de entrenador", icon: UserIcon, roles: ["TRAINER"] },
    { href: "/dashboard/trainer/wallet", label: "Billetera", icon: WalletIcon, roles: ["TRAINER"] },
    { href: "/dashboard/trainer/stats", label: "Estadísticas", icon: ChartBarIcon, roles: ["TRAINER"] },
    // Escuela de fútbol (spec escuela-futbol): administradores y profesores de una escuela
    { href: "/dashboard/school", label: "Mi escuela", icon: FlagIcon, roles: ["SCHOOL"] },
    { href: "/dashboard/notifications", label: "Notificaciones", icon: BellIcon, roles: ["ADMIN", "VENUE_ADMIN", "TRAINER", "SCHOOL_ADMIN"] },
    { href: "/dashboard/support", label: "Ayuda y soporte", icon: QuestionMarkCircleIcon, roles: ["ADMIN", "VENUE_ADMIN", "TRAINER", "SCHOOL"] },
];

/** ¿Estos roles de panel pueden abrir esta ruta? (la ruta o una subruta de un ítem suyo) */
export function canOpenPanelRoute(roles: PanelRole[], path: string): boolean {
    return PANEL_MENU.some((i) => i.roles.some((r) => roles.includes(r))
        && (path === i.href || (i.href !== "/dashboard" && path.startsWith(i.href + "/"))));
}

/** Primera pantalla del panel para estos roles (el inicio, o "Mi escuela" si solo es miembro). */
export function panelHome(roles: PanelRole[]): string {
    return canOpenPanelRoute(roles, "/dashboard") ? "/dashboard" : "/dashboard/school";
}

function SidebarContent({ onClose }: { onClose?: () => void }) {
    const pathname = usePathname();
    const { logout } = useAuth();
    const { user } = useAuthStore();
    const { roles, pendingApplications } = usePanelAccess();
    const isTrainer = user?.role === "TRAINER";
    const schoolOnly = roles.length > 0 && roles.every((r) => r === "SCHOOL" || r === "SCHOOL_ADMIN");
    const visibleItems = PANEL_MENU.filter((item) => item.roles.some((r) => roles.includes(r)));

    return (
      <div className="flex h-full flex-col">
          {/* Marca arriba del menú: ocupa la altura completa y la barra de arriba queda solo para la cuenta */}
          <div className="mb-4 flex items-center justify-between px-1 pt-1">
              <Link href="/" className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white text-[#2F54D6] dark:bg-primary dark:text-white">
                      <TrophyIcon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  {/* text-white! porque globals.css fuerza el color de .font-bold */}
                  <span className="text-lg font-bold text-white! dark:text-foreground!">SportBooking</span>
              </Link>
              {onClose && (
                    <button onClick={onClose} aria-label="Cerrar menú" className="lg:hidden p-1 rounded-lg hover:bg-white/10 dark:hover:bg-default-100">
                        <XMarkIcon className="h-5 w-5 text-white dark:text-default-500" />
                  </button>
              )}
          </div>
          <div className="mb-4 rounded-xl bg-white/10 px-3 py-2.5 dark:bg-default-100">
              <p className="text-sm font-semibold text-white! dark:text-foreground!">{schoolOnly ? "Mi escuela" : isTrainer ? "Mi panel" : "Admin Panel"}</p>
              <p className="text-xs text-white/80 dark:text-default-500">
                  {schoolOnly ? "Escuela de fútbol en SportBooking" : isTrainer ? "Entrenador en SportBooking" : "Gestión de SportBooking"}
              </p>
          </div>
            <nav className="flex-1 space-y-1 overflow-y-auto scrollbar-hide">
                {visibleItems.map((item) => {
                  const Icon = item.icon;
                  const isActive = pathname === item.href || (item.href !== "/dashboard" && pathname.startsWith(item.href + "/"));
                  return (
                      <Link
                          key={item.href}
                          href={item.href}
                    onPress={onClose}
                          aria-current={isActive ? "page" : undefined}
                    className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${isActive
                        ? "bg-white/20 text-white dark:bg-primary/10 dark:text-primary"
                        : "text-white hover:bg-white/10 dark:text-default-600 dark:hover:bg-default-100 dark:hover:text-foreground"
                        }`}
                >
                    <Icon className="h-4 w-4" />
                          <span className="flex-1">{item.label}</span>
                          {/* Postulaciones nuevas (no vistas) de las escuelas que administra */}
                          {item.href === "/dashboard/school" && pendingApplications > 0 && (
                              <span className="min-w-5 rounded-full bg-white px-1.5 text-center text-xs font-semibold text-[#2F54D6] dark:bg-primary dark:text-white"
                                  aria-label={`${pendingApplications} ${pendingApplications === 1 ? "postulación nueva" : "postulaciones nuevas"}`}>
                                  {pendingApplications > 99 ? "99+" : pendingApplications}
                              </span>
                          )}
                </Link>
            );
        })}
          </nav>

            <div className="space-y-1 border-t border-white/20 pt-4 dark:border-divider">
                {/* Salida del panel hacia la vista de cliente (reservar, ver mis reservas) */}
              {/* En escritorio la salida está en la barra de arriba; en el menú del celular se mantiene acá */}
              {onClose && (
              <Link
                    href="/inicio"
                    className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-white hover:bg-white/10 dark:text-default-600 dark:hover:bg-default-100"
              >
                  <ArrowLeftIcon className="h-4 w-4" />
                    Vista de cliente
              </Link>
              )}
                {/* Sobre el azul, el rojo no se lee: en claro va en blanco como el resto */}
              <button
                  onClick={logout}
                    className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-white hover:bg-white/10 dark:text-danger dark:hover:bg-danger/10 transition-colors"
              >
                  <ArrowRightStartOnRectangleIcon className="h-4 w-4" />
                  Cerrar Sesión
              </button>
          </div>
      </div>
    );
}

export function AdminSidebar() {
    const pathname = usePathname();
    const { mobileOpen, close } = useSidebarStore();

    // Cerrar el drawer al cambiar de ruta
    useEffect(() => {
        close();
    }, [pathname, close]);

    return (
        <>
            {/* Mobile overlay + drawer (el botón de abrir vive en el navbar) */}
            {mobileOpen && (
                <div className="fixed inset-0 z-50 lg:hidden">
                    {/* Backdrop */}
                    <div
                        className="absolute inset-0 bg-black/50 backdrop-blur-sm"
                        onClick={close}
                    />
                    {/* Drawer */}
                    <aside className="absolute left-0 top-0 h-full w-72 bg-[#2F54D6] dark:bg-content1 p-4 shadow-xl animate-slide-in-right overflow-y-auto scrollbar-hide">
                        <SidebarContent onClose={close} />
                    </aside>
                </div>
            )}

            {/* Desktop sidebar */}
            <aside className="hidden lg:block sticky top-0 h-full w-64 flex-shrink-0 border-r border-divider bg-[#2F54D6] dark:bg-content1 p-4 overflow-y-auto scrollbar-hide">
                <SidebarContent />
            </aside>
      </>
  );
}
