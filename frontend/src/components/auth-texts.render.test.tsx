// Pruebas de render del texto exacto de login y registro (Req. 1.4-1.6, 9.1).
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

afterEach(cleanup);

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
vi.mock("@/hooks/use-auth", () => ({
    useAuth: () => ({
        login: { mutate: vi.fn(), isPending: false, isError: false, error: null },
        register: { mutate: vi.fn(), isPending: false, isError: false, error: null },
    }),
}));
vi.mock("@/stores/auth-store", () => ({ useAuthStore: (sel: (s: any) => any) => sel({ user: null }) }));
vi.mock("@/lib/supabase", () => ({ supabase: {} }));

import LoginPage from "@/app/(auth)/login/page";
import RegisterPage from "@/app/(auth)/register/page";

describe("Login: textos", () => {
    it("muestra título, subtítulo y enlace de registro con voseo", () => {
        const { container } = render(<LoginPage />);
        expect(screen.getByRole("heading", { name: "¡Hola de nuevo!" })).toBeInTheDocument();
        expect(screen.getByText("Ingresá tus credenciales para continuar")).toBeInTheDocument();
        expect(container.textContent).toMatch(/¿No tenés cuenta\?\s+Registrate gratis/);
        expect(screen.getByRole("link", { name: "Registrate gratis" })).toHaveAttribute("href", "/register");
    });
});

describe("Registro: textos", () => {
    it("muestra el título del panel violeta", () => {
        render(<RegisterPage />);
        expect(screen.getByRole("heading", { name: "Unite a la comunidad deportiva más grande." })).toBeInTheDocument();
    });
});
