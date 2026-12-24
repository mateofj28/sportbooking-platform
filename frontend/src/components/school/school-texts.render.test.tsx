// Pruebas de render: Mis hijos (Req. 13.1, 13.4), modal de postulación (14.1, 14.3) y ApplyBanner (12.1, 13.5).
// La pregunta "¿Cuánto es 2+2?" (14.2) la carga la escuela como dato: no vive en el código y no se prueba acá.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

afterEach(cleanup);

let search = "";
vi.mock("next/navigation", () => ({
    useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
    useSearchParams: () => new URLSearchParams(search),
}));
vi.mock("@/components/layout/navbar", () => ({ Navbar: () => null }));
vi.mock("@/components/school/feed-modal", () => ({ FeedModal: () => null }));
vi.mock("@/components/school/student-form-modal", () => ({ StudentFormModal: () => null }));
vi.mock("@/stores/auth-store", () => ({
    useAuthStore: () => ({ isAuthenticated: true, isHydrated: true }),
}));
vi.mock("@/stores/toast-store", () => ({ useToastStore: (sel: (s: any) => any) => sel({ addToast: vi.fn() }) }));
vi.mock("@/hooks/use-wallet", () => ({ useMyBalance: () => ({ data: 100000, isLoading: false }) }));

const student = {
    studentId: "s1", firstName: "Lola", lastName: "Pérez", age: 9, dni: "12345678", birthDate: "2016-01-01",
    emergencyName: "Ana", emergencyPhone: "+54 1122334455", enrollments: [],
};
vi.mock("@/hooks/use-schools", () => {
    const mut = () => ({ mutate: vi.fn(), isPending: false });
    return {
        useMyStudents: () => ({ data: [student], isLoading: false }),
        useMySchoolAlerts: () => ({ data: undefined }),
        useDeleteStudent: mut, useDropEnrollment: mut, usePaySchoolFee: mut, useSetSchoolAutoPay: mut,
        useWithdrawApplication: mut, useApplyToSchool: mut, useSaveStudent: mut,
    };
});

import MyStudentsPage from "@/app/(client)/mis-alumnos/page";
import { ApplyModal } from "@/components/school/apply-modal";
import { ApplyBanner } from "@/components/school/apply-banner";

beforeEach(() => { search = ""; });

describe("Mis hijos: textos", () => {
    it("muestra el botón de agregar y el enlace de postulación", () => {
        render(<MyStudentsPage />);
        expect(screen.getByRole("button", { name: "+Agregar hijo/a" })).toBeInTheDocument();
        const link = screen.getByRole("link", { name: "Buscá una" });
        expect(link).toHaveAttribute("href", "/escuelas?desde=hijos");
        expect(link.closest("p")?.textContent).toBe("Sin escuelas todavía. Buscá una y postulalo/a");
    });
});

describe("Modal de postulación: textos", () => {
    const school: any = {
        schoolId: "sc1", name: "Escuela Sur", questions: [],
        divisions: [{ id: "d1", name: "Sub 9", finalFee: 5000, spotsLeft: 3 }],
    };
    it("muestra la ayuda de división y el aviso de cuota", () => {
        render(<ApplyModal school={school} divisionId="d1" isOpen onClose={() => { }} />);
        expect(screen.getByText("Al pasar la aprobación la escuela puede reubicarlo/a en otra división.")).toBeInTheDocument();
        expect(screen.getByText(
            "Si es aprobado/a por la escuela, la primera cuota se cobra con lo retenido. Caso contrario, te devolvemos los créditos. Una vez que la cuota es abonada no hay devolución.",
        )).toBeInTheDocument();
    });
});

describe("ApplyBanner", () => {
    it("es visible sin query", () => {
        render(<ApplyBanner />);
        expect(screen.getByText("Postulá a tu hijo/a")).toBeInTheDocument();
        expect(screen.getByText(/Para acceder a la evaluación se abona la primera cuota/)).toBeInTheDocument();
    });
    it("no aparece con ?desde=hijos", () => {
        search = "desde=hijos";
        render(<ApplyBanner />);
        expect(screen.queryByText("Postulá a tu hijo/a")).not.toBeInTheDocument();
    });
});
