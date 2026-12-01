// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../src/api/client";
import { crearEvento, editarEvento, esEvento, listarEventos, type EventoRequest } from "../src/api/eventos";

afterEach(() => vi.unstubAllGlobals());

interface Peticion {
  url: string | URL | Request;
  opciones: RequestInit;
}

const EVENTO = {
  id: 31,
  proyectoId: 7,
  nombre: "Sesión 1 — Introducción",
  fechaHora: Date.UTC(2027, 2, 15, 21, 30),
  cuposMaximos: 30,
  quorumMinimo: 10,
  recinto: "Sede vecinal UV 12",
  direccion: "Av. Matta 1234, Santiago",
  latitud: -33.4489,
  longitud: -70.6693,
  radioMetros: 150,
};

const DATOS: EventoRequest = {
  nombre: EVENTO.nombre,
  fechaHora: EVENTO.fechaHora,
  cuposMaximos: EVENTO.cuposMaximos,
  quorumMinimo: EVENTO.quorumMinimo,
  recinto: EVENTO.recinto,
  direccion: EVENTO.direccion,
  latitud: EVENTO.latitud,
  longitud: EVENTO.longitud,
  radioMetros: EVENTO.radioMetros,
};

const autorizacion = (peticion: Peticion | undefined) =>
  (peticion?.opciones.headers as Record<string, string> | undefined)?.Authorization;

const capturar = (respuesta: () => Response) => {
  const peticiones: Peticion[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, opciones: RequestInit) => {
      peticiones.push({ url, opciones });
      return respuesta();
    }),
  );
  return peticiones;
};

describe("api/eventos", () => {
  it("listarEventos pide las sesiones del curso con el JWT y la señal de cancelación", async () => {
    const peticiones = capturar(() => new Response(JSON.stringify([EVENTO]), { status: 200 }));
    const controlador = new AbortController();

    expect(await listarEventos(7, "jwt", controlador.signal)).toEqual([EVENTO]);
    expect(peticiones[0].url).toBe("/api/cursos/7/eventos");
    expect(peticiones[0].opciones.method).toBe("GET");
    expect(peticiones[0].opciones.signal).toBe(controlador.signal);
    expect(autorizacion(peticiones[0])).toBe("Bearer jwt");
  });

  it("crearEvento envía el EventoRequest completo mediante POST", async () => {
    const peticiones = capturar(() => new Response(JSON.stringify(EVENTO), { status: 201 }));

    expect(await crearEvento(7, DATOS, "jwt")).toEqual(EVENTO);
    expect(peticiones[0].url).toBe("/api/cursos/7/eventos");
    expect(peticiones[0].opciones.method).toBe("POST");
    expect(autorizacion(peticiones[0])).toBe("Bearer jwt");
    expect(JSON.parse(String(peticiones[0].opciones.body))).toEqual(DATOS);
  });

  it("editarEvento usa PUT en la ruta de la sesión", async () => {
    const peticiones = capturar(() => new Response(JSON.stringify(EVENTO), { status: 200 }));

    await editarEvento(7, 31, DATOS, "jwt");
    expect(peticiones[0].url).toBe("/api/cursos/7/eventos/31");
    expect(peticiones[0].opciones.method).toBe("PUT");
    expect(JSON.parse(String(peticiones[0].opciones.body))).toEqual(DATOS);
  });

  it("conserva el mensaje del backend (409 curso finalizado, 404 sesión)", async () => {
    capturar(
      () =>
        new Response(JSON.stringify({ error: "No se pueden agregar eventos a un curso finalizado" }), {
          status: 409,
        }),
    );
    const creacion = crearEvento(7, DATOS, "jwt");
    await expect(creacion).rejects.toBeInstanceOf(ApiError);
    await expect(creacion).rejects.toMatchObject({
      status: 409,
      message: "No se pueden agregar eventos a un curso finalizado",
    });

    capturar(() => new Response(JSON.stringify({ error: "Evento no encontrado" }), { status: 404 }));
    await expect(editarEvento(7, 99, DATOS, "jwt")).rejects.toMatchObject({
      status: 404,
      message: "Evento no encontrado",
    });
  });

  it("rechaza respuestas con formato inesperado antes de llegar al mapa", async () => {
    capturar(() => new Response(JSON.stringify([{ ...EVENTO, latitud: null }]), { status: 200 }));
    await expect(listarEventos(7, "jwt")).rejects.toMatchObject({ status: 502 });

    capturar(() => new Response(JSON.stringify({ mensaje: "ok" }), { status: 200 }));
    await expect(listarEventos(7, "jwt")).rejects.toMatchObject({ status: 502 });

    capturar(() => new Response(JSON.stringify({ id: 1 }), { status: 201 }));
    await expect(crearEvento(7, DATOS, "jwt")).rejects.toMatchObject({
      status: 502,
      message: "El servidor devolvió una sesión con formato inesperado.",
    });
  });

  it("esEvento exige números finitos y textos", () => {
    expect(esEvento(EVENTO)).toBe(true);
    expect(esEvento(null)).toBe(false);
    expect(esEvento({ ...EVENTO, longitud: Number.NaN })).toBe(false);
    expect(esEvento({ ...EVENTO, recinto: undefined })).toBe(false);
  });
});
