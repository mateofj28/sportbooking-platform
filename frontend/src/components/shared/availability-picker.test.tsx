import { describe, it, expect, vi } from "vitest";
import { render, screen, waitFor, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach } from "vitest";

// Una RPC con un horario libre y otro ocupado, para cualquier día.
vi.mock("@/lib/supabase", () => ({
    supabase: {
        rpc: vi.fn(async () => ({
            data: {
                available: true,
                slots: [
                    { time: "18:00", available: true },
                    { time: "19:00", available: false },
                ],
            },
            error: null,
        })),
    },
}));

import { AvailabilityPicker } from "./availability-picker";
import { formatClock } from "@/lib/datetime";

afterEach(cleanup);

const facility = {
    id: "fac-1",
    minBookingDuration: 60,
    maxBookingDuration: 60,
    sport: { name: "Fútbol" },
    pricing: [],
    schedules: [0, 1, 2, 3, 4, 5, 6].map((d) => ({
        id: `s${d}`,
        dayOfWeek: d,
        openTime: "08:00",
        closeTime: "23:00",
        isActive: true,
    })),
} as any;

describe("AvailabilityPicker: horario ocupado (Req. 7.1, 7.4)", () => {
    it("el horario ocupado tiene bg-default-200, disabled y aria-disabled; el libre no", async () => {
        const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
        render(
            <QueryClientProvider client={qc}>
                <AvailabilityPicker facility={facility} onChange={() => {}} />
            </QueryClientProvider>,
        );

        const busy = (await screen.findByText(formatClock("19:00"))).closest("button")!;
        await waitFor(() => expect(busy).toBeDisabled());
        expect(busy).toHaveClass("bg-default-200");
        expect(busy).toHaveAttribute("aria-disabled", "true");

        const free = screen.getByText(formatClock("18:00")).closest("button")!;
        expect(free).not.toBeDisabled();
        expect(free).not.toHaveClass("bg-default-200");
        expect(free).not.toHaveAttribute("aria-disabled");
    });
});
