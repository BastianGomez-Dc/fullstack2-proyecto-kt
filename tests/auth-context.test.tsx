import { act, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { listarCursos } from "../src/api/cursos";

// Cognito simulado: se prueba solo cómo el contexto maneja la sesión
const cognito = vi.hoisted(() => {
  class CognitoError extends Error {}
  return {
    CognitoError,
    obtenerSesion: vi.fn(),
    iniciarSesionCognito: vi.fn(),
    cerrarSesionCognito: vi.fn(),
  };
});

vi.mock("../src/auth/cognito", () => cognito);

import { AuthProvider, MENSAJE_SESION_EXPIRADA, useAuth } from "../src/contexts/AuthContext";

const MARGEN_MS = 60_000;

const sesion = (token: string, msHastaVencer = 3_600_000) => ({
  token,
  usuario: { id: "u-1", username: "ana@syncpass.cl", nombre: "Ana Rojas", rol: "ADMINISTRADOR" },
  expiraEn: Date.now() + msHastaVencer,
});

let auth: ReturnType<typeof useAuth>;

const Sonda = () => {
  auth = useAuth();
  return (
    <>
      <p data-testid="estado">{auth.isReady ? (auth.token ?? "sin-sesion") : "cargando"}</p>
      <p data-testid="error">{auth.error ?? ""}</p>
    </>
  );
};

const montar = async () => {
  render(
    <AuthProvider>
      <Sonda />
    </AuthProvider>,
  );
  await waitFor(() => expect(screen.getByTestId("estado")).not.toHaveTextContent("cargando"));
};

const estado = () => screen.getByTestId("estado").textContent;

describe("AuthContext", () => {
  beforeEach(() => {
    cognito.obtenerSesion.mockResolvedValue(null);
    cognito.cerrarSesionCognito.mockResolvedValue(undefined);
  });

  // Restaura Date.now y console.error espiados
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("useAuth exige un AuthProvider", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => render(<Sonda />)).toThrow(/AuthProvider/);
  });

  it("restaura la sesión guardada al cargar la app", async () => {
    cognito.obtenerSesion.mockResolvedValue(sesion("token-guardado"));
    await montar();

    expect(estado()).toBe("token-guardado");
    expect(auth.usuario?.rol).toBe("ADMINISTRADOR");
  });

  it("sin sesión guardada queda como visitante", async () => {
    await montar();

    expect(estado()).toBe("sin-sesion");
    expect(auth.isAuthenticated).toBe(false);
  });

  it("cerrar sesión borra la sesión local al instante y revoca los tokens en Cognito", async () => {
    cognito.obtenerSesion.mockResolvedValue(sesion("token-1"));
    // La revocación nunca responde (sin conexión): la interfaz igual queda sin sesión
    cognito.cerrarSesionCognito.mockReturnValue(new Promise(() => {}));
    await montar();

    act(() => void auth.cerrarSesion());

    expect(estado()).toBe("sin-sesion");
    expect(cognito.cerrarSesionCognito).toHaveBeenCalledTimes(1);
  });

  it("un nuevo inicio de sesión espera a que termine el cierre anterior", async () => {
    let terminarCierre = () => {};
    cognito.cerrarSesionCognito.mockReturnValue(new Promise<void>((resolver) => (terminarCierre = resolver)));
    cognito.iniciarSesionCognito.mockResolvedValue(sesion("token-nuevo"));
    await montar();

    act(() => void auth.cerrarSesion());
    let resultado: Promise<boolean> = Promise.resolve(false);
    act(() => {
      resultado = auth.iniciarSesion("ana@syncpass.cl", "Clave#2026");
    });
    await Promise.resolve();
    expect(cognito.iniciarSesionCognito).not.toHaveBeenCalled();

    await act(async () => {
      terminarCierre();
      await resultado;
    });
    expect(cognito.iniciarSesionCognito).toHaveBeenCalledWith("ana@syncpass.cl", "Clave#2026");
    expect(estado()).toBe("token-nuevo");
  });

  it("muestra el mensaje de Cognito si el inicio de sesión falla", async () => {
    cognito.iniciarSesionCognito.mockRejectedValue(new cognito.CognitoError("El usuario o la contraseña no son correctos."));
    await montar();

    let ok = true;
    await act(async () => {
      ok = await auth.iniciarSesion("ana", "mala");
    });

    expect(ok).toBe(false);
    expect(screen.getByTestId("error")).toHaveTextContent("El usuario o la contraseña no son correctos.");
  });

  it("un error inesperado al iniciar sesión se informa como problema de conexión", async () => {
    cognito.iniciarSesionCognito.mockRejectedValue(new TypeError("Failed to fetch"));
    await montar();

    await act(async () => {
      await auth.iniciarSesion("ana", "Clave#2026");
    });

    expect(screen.getByTestId("error")).toHaveTextContent(/No pudimos conectar/);
  });

  it("renueva el access token antes de que venza", async () => {
    cognito.obtenerSesion.mockImplementation(async (forzar?: boolean) =>
      forzar ? sesion("token-renovado") : sesion("token-por-vencer", MARGEN_MS + 150),
    );
    await montar();
    expect(estado()).toBe("token-por-vencer");

    await waitFor(() => expect(estado()).toBe("token-renovado"));
    expect(cognito.obtenerSesion).toHaveBeenCalledWith(true);
  });

  it("si Cognito rechaza la renovación (refresh token revocado), la sesión termina con aviso", async () => {
    cognito.obtenerSesion.mockImplementation(async (forzar?: boolean) => {
      if (forzar) throw Object.assign(new Error("Refresh Token has been revoked"), { name: "NotAuthorizedException" });
      return sesion("token-por-vencer", MARGEN_MS + 100);
    });
    await montar();

    await waitFor(() => expect(estado()).toBe("sin-sesion"));
    expect(screen.getByTestId("error")).toHaveTextContent(MENSAJE_SESION_EXPIRADA);
    expect(cognito.cerrarSesionCognito).toHaveBeenCalled();
  });

  describe("cuando el backend responde 401", () => {
    const responder401 = () =>
      vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ error: "Token revocado" }), { status: 401 })));

    it("con un token vigente: Cognito lo revocó y la sesión termina", async () => {
      cognito.obtenerSesion.mockResolvedValue(sesion("token-revocado"));
      responder401();
      await montar();

      await act(async () => {
        await listarCursos("token-revocado").catch(() => undefined);
      });

      expect(estado()).toBe("sin-sesion");
      expect(screen.getByTestId("error")).toHaveTextContent(MENSAJE_SESION_EXPIRADA);
      expect(cognito.cerrarSesionCognito).toHaveBeenCalledTimes(1);
    });

    it("con un token a punto de vencer: se renueva en vez de cerrar la sesión", async () => {
      const ahora = Date.now();
      cognito.obtenerSesion.mockImplementation(async (forzar?: boolean) =>
        forzar ? sesion("token-renovado") : sesion("token-viejo", 2 * 3_600_000),
      );
      responder401();
      await montar();
      // Simula que el equipo estuvo suspendido: el reloj avanzó hasta casi el vencimiento
      vi.spyOn(Date, "now").mockReturnValue(ahora + 2 * 3_600_000 - 30_000);

      await act(async () => {
        await listarCursos("token-viejo").catch(() => undefined);
      });

      await waitFor(() => expect(estado()).toBe("token-renovado"));
      expect(cognito.obtenerSesion).toHaveBeenCalledWith(true);
      expect(cognito.cerrarSesionCognito).not.toHaveBeenCalled();
    });

    it("de una petición con un token que ya se reemplazó: no hace nada", async () => {
      cognito.obtenerSesion.mockResolvedValue(sesion("token-actual"));
      responder401();
      await montar();

      await act(async () => {
        await listarCursos("token-anterior").catch(() => undefined);
      });

      expect(estado()).toBe("token-actual");
      expect(cognito.cerrarSesionCognito).not.toHaveBeenCalled();
    });
  });
});
