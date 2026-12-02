// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

// Amplify simulado: ninguna prueba llama a Cognito
const amplify = vi.hoisted(() => ({
  fetchAuthSession: vi.fn(),
  signIn: vi.fn(),
  signOut: vi.fn(),
}));

vi.mock("aws-amplify", () => ({ Amplify: { configure: vi.fn() } }));
vi.mock("aws-amplify/auth", () => amplify);

import { cerrarSesionCognito, CognitoError, iniciarSesionCognito, obtenerSesion } from "../src/auth/cognito";

const EXP = 1_900_000_000;

const tokens = {
  accessToken: { toString: () => "access.jwt", payload: { token_use: "access", client_id: "cliente", exp: EXP } },
  idToken: {
    toString: () => "id.jwt",
    payload: { sub: "u-1", email: "ana@syncpass.cl", name: "Ana Rojas", "cognito:groups": ["ADMINISTRADOR"] },
  },
};

const error = (name: string) => Object.assign(new Error(name), { name });

describe("cognito: sesión y tokens", () => {
  beforeEach(() => {
    amplify.fetchAuthSession.mockResolvedValue({ tokens });
    amplify.signOut.mockResolvedValue(undefined);
  });

  it("obtenerSesion entrega el ACCESS token (no el ID token) y su vencimiento", async () => {
    const sesion = await obtenerSesion();

    // El backend valida token_use=access y client_id: el ID token no le sirve
    expect(sesion?.token).toBe("access.jwt");
    expect(sesion?.expiraEn).toBe(EXP * 1000);
    expect(sesion?.usuario).toEqual({ id: "u-1", username: "ana@syncpass.cl", nombre: "Ana Rojas", rol: "ADMINISTRADOR" });
    expect(amplify.fetchAuthSession).toHaveBeenCalledWith({ forceRefresh: false });
  });

  it("obtenerSesion(true) fuerza la renovación con el refresh token", async () => {
    await obtenerSesion(true);

    expect(amplify.fetchAuthSession).toHaveBeenCalledWith({ forceRefresh: true });
  });

  it("obtenerSesion devuelve null si no hay sesión guardada", async () => {
    amplify.fetchAuthSession.mockResolvedValue({ tokens: undefined });

    await expect(obtenerSesion()).resolves.toBeNull();
  });

  it("cerrarSesionCognito revoca los tokens con un cierre global (GlobalSignOut)", async () => {
    await cerrarSesionCognito();

    expect(amplify.signOut).toHaveBeenCalledTimes(1);
    expect(amplify.signOut).toHaveBeenCalledWith({ global: true });
  });

  it("si el cierre global falla, borra la sesión local y no lanza", async () => {
    amplify.signOut.mockRejectedValueOnce(error("NetworkError")).mockRejectedValueOnce(error("NetworkError"));

    await expect(cerrarSesionCognito()).resolves.toBeUndefined();
    expect(amplify.signOut).toHaveBeenNthCalledWith(1, { global: true });
    expect(amplify.signOut).toHaveBeenNthCalledWith(2);
  });
});

describe("cognito: inicio de sesión", () => {
  beforeEach(() => {
    amplify.fetchAuthSession.mockResolvedValue({ tokens });
  });

  it("devuelve la sesión cuando Cognito acepta las credenciales", async () => {
    amplify.signIn.mockResolvedValue({ isSignedIn: true, nextStep: { signInStep: "DONE" } });

    const sesion = await iniciarSesionCognito("ana@syncpass.cl", "Clave#2026");

    expect(amplify.signIn).toHaveBeenCalledWith({ username: "ana@syncpass.cl", password: "Clave#2026" });
    expect(sesion.token).toBe("access.jwt");
  });

  it("traduce las credenciales incorrectas a un mensaje en español", async () => {
    amplify.signIn.mockRejectedValue(error("NotAuthorizedException"));

    await expect(iniciarSesionCognito("ana", "mala")).rejects.toThrow("El usuario o la contraseña no son correctos.");
  });

  it("avisa los pasos adicionales que SyncPass no maneja", async () => {
    amplify.signIn.mockResolvedValue({ isSignedIn: false, nextStep: { signInStep: "CONFIRM_SIGN_UP" } });

    const promesa = iniciarSesionCognito("ana", "Clave#2026");
    await expect(promesa).rejects.toBeInstanceOf(CognitoError);
    await expect(promesa).rejects.toThrow(/no está confirmada/);
  });

  it("reutiliza una sesión abierta de antes", async () => {
    amplify.signIn.mockRejectedValue(error("UserAlreadyAuthenticatedException"));

    await expect(iniciarSesionCognito("ana", "Clave#2026")).resolves.toMatchObject({ token: "access.jwt" });
  });

  it("falla con un mensaje genérico si Cognito no entrega tokens", async () => {
    amplify.signIn.mockResolvedValue({ isSignedIn: true, nextStep: { signInStep: "DONE" } });
    amplify.fetchAuthSession.mockResolvedValue({ tokens: undefined });

    await expect(iniciarSesionCognito("ana", "Clave#2026")).rejects.toThrow(/Revisa tu conexión/);
  });
});
