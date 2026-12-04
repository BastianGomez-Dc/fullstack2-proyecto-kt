import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ useAuth: vi.fn() }));

vi.mock("../src/contexts/AuthContext", () => ({ useAuth: mocks.useAuth }));

import App from "../src/App";

const visitante = {
  token: null,
  usuario: null,
  isAuthenticated: false,
  isReady: true,
  isLoading: false,
  error: null,
  iniciarSesion: vi.fn(),
  cerrarSesion: vi.fn(),
};

const conRol = (rol: string) => ({
  ...visitante,
  token: "jwt-de-prueba",
  usuario: { id: "1", username: "ana", rol },
  isAuthenticated: true,
});

describe("App (render básico)", () => {
  beforeEach(() => {
    window.history.pushState({}, "", "/");
    mocks.useAuth.mockReturnValue(visitante);
    // Sin backend: las páginas muestran su estado de error de carga
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 503 })));
  });

  afterEach(() => {
    window.history.pushState({}, "", "/");
  });

  it("renderiza la portada pública en la ruta raíz", () => {
    render(<App />);

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("De tu curso a la acreditación");
    expect(document.title).toBe("SyncPass");
  });

  it("renderiza la vista 404 para una ruta desconocida", async () => {
    window.history.pushState({}, "", "/ruta-inexistente");
    render(<App />);

    // Las páginas fuera de la portada se cargan de forma diferida (React.lazy)
    expect(await screen.findByRole("heading", { name: /no encontramos esta página/i })).toBeInTheDocument();
    expect(document.title).toBe("Página no encontrada");
  });

  it("protege /cursos: un visitante termina en /login", async () => {
    window.history.pushState({}, "", "/cursos");
    render(<App />);

    // La página de login se descarga aparte (lazy) e importa Amplify: puede tardar más de 1 s en jsdom
    expect(await screen.findByRole("heading", { name: /hola de nuevo/i }, { timeout: 8000 })).toBeInTheDocument();
    expect(window.location.pathname).toBe("/login");
  }, 10000);

  it("protege /notifications por rol: un voluntario ve «Acceso denegado»", async () => {
    mocks.useAuth.mockReturnValue(conRol("VOLUNTARIO"));
    window.history.pushState({}, "", "/notifications");
    render(<App />);

    expect(await screen.findByRole("heading", { name: "Acceso denegado" })).toBeInTheDocument();
    expect(window.location.pathname).toBe("/notifications");
  });

  it("un administrador entra a /notifications", async () => {
    mocks.useAuth.mockReturnValue(conRol("ADMINISTRADOR"));
    window.history.pushState({}, "", "/notifications");
    render(<App />);

    expect(await screen.findByRole("heading", { name: /notificaciones push/i })).toBeInTheDocument();
  });
});
