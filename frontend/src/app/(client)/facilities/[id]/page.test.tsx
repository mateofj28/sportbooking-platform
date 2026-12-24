/**
 * Redirección tras reservar (Req. 8.1-8.3).
 * Se monta la página real; solo se simulan sus dependencias externas (datos, navbar,
 * modal de pago y router). Las mutaciones usan react-query real, así que el éxito y el
 * error recorren el mismo camino que en producción (onSuccess de mutate()).
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const h = vi.hoisted(() => ({
    push: vi.fn(),
    bookingFn: vi.fn(),
    recurringFn: vi.fn(),
}));

vi.mock("next/navigation", () => ({
    useRouter: () => ({ push: h.push, back: vi.fn(), replace: vi.fn() }),
}));

vi.mock("@/lib/supabase", () => ({ supabase: { rpc: vi.fn() } }));

vi.mock("@/components/layout/navbar", () => ({ Navbar: () => null }));
vi.mock("@/components/shared/insufficient-balance", () => ({ InsufficientBalance: () => null }));
vi.mock("@/components/shared/recurring-pay-modal", () => ({
    RecurringPayModal: ({ isOpen, onConfirm }: any) =>
        isOpen ? <button onClick={() => onConfirm("ALL")}>mock-pagar-todo</button> : null,
}));

vi.mock("@/stores/auth-store", () => ({
    useAuthStore: () => ({ isAuthenticated: true }),
}));
vi.mock("@/hooks/use-wallet", () => ({
    useMyBalance: () => ({ data: 1_000_000, isLoading: false }),
}));
vi.mock("@/hooks/use-availability-realtime", () => ({ useAvailabilityRealtime: () => {} }));
vi.mock("@/hooks/use-availability", () => ({
    useFacilityAvailability: () => ({
        data: { available: true, slots: [{ time: "20:00", available: true }] },
        isLoading: false,
    }),
    useAvailabilitySummary: () => ({ byFacility: new Map(), isLoading: false }),
}));

const facility = {
    id: "fac-1",
    name: "Cancha 1",
    description: "",
    minBookingDuration: 60,
    maxBookingDuration: 60,
    venue: { id: "v1", name: "Complejo", address: "Calle 1", city: "Ciudad" },
    sport: { id: "sp1", name: "Fútbol 5", billingType: "PER_SESSION" },
    pricing: [
        {
            id: "p1",
            dayOfWeek: null,
            startTime: "00:00",
            endTime: "23:59",
            pricePerHour: 1000,
            profitPercent: 10,
            isActive: true,
        },
    ],
    schedules: [0, 1, 2, 3, 4, 5, 6].map((d) => ({
        id: `s${d}`,
        dayOfWeek: d,
        openTime: "08:00",
        closeTime: "23:00",
        isActive: true,
    })),
} as any;

vi.mock("@/hooks/use-facilities", () => ({
    useFacility: () => ({ data: facility, isLoading: false }),
    useFacilities: () => ({ data: [] }),
}));

vi.mock("@/hooks/use-bookings", async () => {
    const { useMutation } = await import("@tanstack/react-query");
    return {
        useCreateBooking: () => useMutation({ mutationFn: (v: unknown) => h.bookingFn(v) }),
        useCreateRecurringBooking: () => useMutation({ mutationFn: (v: unknown) => h.recurringFn(v) }),
    };
});

import FacilityPage from "./page";
import { arTodayLocalDate } from "@/lib/clock";

const DAY_BUTTON = /^(Hoy|Dom|Lun|Mar|Mié|Jue|Vie|Sáb)\d+/;

function mount() {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
    // Promesa ya resuelta con estado, para que `use(params)` no suspenda.
    const value = { id: "fac-1" };
    const params = Object.assign(Promise.resolve(value), { status: "fulfilled", value }) as Promise<{ id: string }>;
    return render(
        <QueryClientProvider client={qc}>
            <FacilityPage params={params} />
        </QueryClientProvider>,
    );
}

/** Elige un día a 3 días de hoy (fuera de la ventana de 24 h, sin modal de aviso) y el horario de las 20:00. */
async function pickFutureSlot() {
    const target = arTodayLocalDate();
    target.setDate(target.getDate() + 3);
    const dayBtn = screen
        .getAllByRole("button")
        .find((b) => DAY_BUTTON.test(b.textContent ?? "") && (b.textContent ?? "").includes(String(target.getDate())))!;
    fireEvent.click(dayBtn);
    fireEvent.click(await screen.findByText("8:00 pm"));
}

beforeEach(() => {
    h.push.mockReset();
    h.bookingFn.mockReset();
    h.recurringFn.mockReset();
});
afterEach(cleanup);

describe("Redirección tras reservar", () => {
    it("reserva única con éxito: push('/bookings') sin pantalla intermedia (8.1)", async () => {
        h.bookingFn.mockResolvedValue({ id: "b1" });
        mount();
        await pickFutureSlot();
        fireEvent.click(await screen.findByRole("button", { name: /Confirmar Reserva/ }));
        await waitFor(() => expect(h.push).toHaveBeenCalledWith("/bookings"));
        expect(h.push).toHaveBeenCalledTimes(1);
    });

    it("reserva única con error: no redirige y muestra el error (8.3)", async () => {
        h.bookingFn.mockRejectedValue(new Error("Sin cupo"));
        mount();
        await pickFutureSlot();
        fireEvent.click(await screen.findByRole("button", { name: /Confirmar Reserva/ }));
        expect(await screen.findByText("Sin cupo")).toBeInTheDocument();
        expect(h.push).not.toHaveBeenCalled();
    });

    it("turno fijo con éxito: push('/bookings') (8.2)", async () => {
        h.recurringFn.mockResolvedValue({ skippedCount: 0 });
        mount();
        fireEvent.click(screen.getByText("Turno fijo (semanal)"));
        await pickFutureSlot();
        fireEvent.click(await screen.findByRole("button", { name: /Crear turno fijo/ }));
        fireEvent.click(await screen.findByText("mock-pagar-todo"));
        await waitFor(() => expect(h.push).toHaveBeenCalledWith("/bookings"));
    });

    it("turno fijo con error: no redirige (8.3)", async () => {
        h.recurringFn.mockRejectedValue(new Error("Sin tarifa"));
        mount();
        fireEvent.click(screen.getByText("Turno fijo (semanal)"));
        await pickFutureSlot();
        fireEvent.click(await screen.findByRole("button", { name: /Crear turno fijo/ }));
        fireEvent.click(await screen.findByText("mock-pagar-todo"));
        await waitFor(() => expect(h.recurringFn).toHaveBeenCalled());
        await screen.findByText("Sin tarifa");
        expect(h.push).not.toHaveBeenCalled();
    });
});
