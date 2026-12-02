// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { apiRequest, configurarRechazoDeToken } from "../src/api/client";
import { crearCurso, desactivarCurso, editarCurso, listarCursos, listarCursosRecientes, obtenerCurso } from "../src/api/cursos";
import { crearEvento, editarEvento, listarEventos, type EventoRequest } from "../src/api/eventos";
import { enviarNotificacionManual, getHistorial } from "../src/api/notifications";
import { confirmarRegistro, reenviarCodigo, registrarUsuario } from "../src/api/registro";

const TOKEN = "access.jwt.de-prueba";

const EVENTO: EventoRequest = {
  nombre: "Sesión 1",
  fechaHora: 1_800_000_000_000,
  cuposMaximos: 30,
  quorumMinimo: 5,
  recinto: "Sede vecinal",
  direccion: "Av. Siempre Viva 123",
  latitud: -33.45,
  longitud: -70.66,
  radioMetros: 100,
};

const CURSO = {
  titulo: "Huertos",
  areaTematica: "Medio ambiente",
  unidadVecinal: "UV 12",
  fechaInicio: "2026-12-01",
  fechaTermino: "2026-12-31",
  estado: "PLANIFICADO" as const,
};

// Respuesta mínima con la forma que valida cada cliente
function respuestaPara(url: string, metodo: string): unknown {
  if (url.includes("/eventos")) return metodo === "GET" ? [] : { ...EVENTO, id: 7, proyectoId: 1 };
  if (url.endsWith("/notifications/manual")) return { mensaje: "ok", enviadoEn: "2026-12-01T10:00:00" };
  if (url.endsWith("/notifications/historial")) return [];
  return {};
}

let fetchSimulado: ReturnType<typeof vi.fn>;

const cabeceras = (llamada: number) => (fetchSimulado.mock.calls[llamada][1] as RequestInit).headers as Record<string, string>;

describe("Bearer token en las llamadas al backend (src/api/client.ts)", () => {
  beforeEach(() => {
    fetchSimulado = vi.fn(async (url: string, init: RequestInit) =>
      new Response(JSON.stringify(respuestaPara(url, init.method ?? "GET")), { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchSimulado);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    configurarRechazoDeToken(null);
  });

  it("cada endpoint protegido envía Authorization: Bearer <access token>", async () => {
    const protegidas = [
      () => listarCursos(TOKEN),
      () => obtenerCurso(1, TOKEN),
      () => crearCurso(CURSO, TOKEN),
      () => editarCurso(1, { titulo: "Nuevo" }, TOKEN),
      () => desactivarCurso(1, TOKEN),
      () => listarEventos(1, TOKEN),
      () => crearEvento(1, EVENTO, TOKEN),
      () => editarEvento(1, 7, EVENTO, TOKEN),
      () => enviarNotificacionManual({ titulo: "Hola", cuerpo: "Mensaje", roles: [] }, TOKEN),
      () => getHistorial(TOKEN),
    ];
    for (const llamar of protegidas) await llamar();

    expect(fetchSimulado).toHaveBeenCalledTimes(protegidas.length);
    protegidas.forEach((_, i) => expect(cabeceras(i).Authorization).toBe(`Bearer ${TOKEN}`));
  });

  it("los endpoints públicos no envían token", async () => {
    await listarCursosRecientes();
    await registrarUsuario({ nombre: "Ana", email: "ana@syncpass.cl", telefono: "+56912345678", password: "Clave#2026" });
    await confirmarRegistro({ email: "ana@syncpass.cl", codigo: "123456" });
    await reenviarCodigo({ email: "ana@syncpass.cl" });

    for (let i = 0; i < 4; i++) expect(cabeceras(i)).not.toHaveProperty("Authorization");
  });

  it("un 401 a una petición con token avisa a la sesión (token vencido o revocado)", async () => {
    const alRechazar = vi.fn();
    configurarRechazoDeToken(alRechazar);
    fetchSimulado.mockResolvedValueOnce(new Response("{}", { status: 401 }));

    await expect(listarCursos(TOKEN)).rejects.toMatchObject({ status: 401, message: expect.stringMatching(/Sesión no válida/) });
    expect(alRechazar).toHaveBeenCalledWith(TOKEN);
  });

  it("no avisa ante un 401 sin token ni ante otros errores", async () => {
    const alRechazar = vi.fn();
    configurarRechazoDeToken(alRechazar);
    fetchSimulado
      .mockResolvedValueOnce(new Response("{}", { status: 401 }))
      .mockResolvedValueOnce(new Response("{}", { status: 403 }));

    await expect(apiRequest("/publico")).rejects.toMatchObject({ status: 401 });
    await expect(listarCursos(TOKEN)).rejects.toMatchObject({ status: 403 });
    expect(alRechazar).not.toHaveBeenCalled();
  });
});
