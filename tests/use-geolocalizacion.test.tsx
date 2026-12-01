import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  MENSAJES_GEOLOCALIZACION,
  OPCIONES_GEOLOCALIZACION,
  useGeolocalizacion,
} from "../src/hooks/useGeolocalizacion";

type Exito = (posicion: { coords: { latitude: number; longitude: number; accuracy: number } }) => void;
type Fallo = (error: { code: number; message: string }) => void;

/** Instala un navigator.geolocation simulado (jsdom no lo trae). */
function simularGeolocalizacion(implementacion: (exito: Exito, fallo: Fallo, opciones?: PositionOptions) => void) {
  const getCurrentPosition = vi.fn(implementacion);
  Object.defineProperty(window.navigator, "geolocation", {
    configurable: true,
    value: { getCurrentPosition },
  });
  return getCurrentPosition;
}

afterEach(() => {
  Reflect.deleteProperty(window.navigator, "geolocation");
});

describe("useGeolocalizacion", () => {
  it("entrega la posición con alta precisión y tiempo límite", async () => {
    const getCurrentPosition = simularGeolocalizacion((exito) =>
      exito({ coords: { latitude: -33.45, longitude: -70.66, accuracy: 12.5 } }),
    );
    const { result } = renderHook(() => useGeolocalizacion());
    expect(result.current.estado).toEqual({ tipo: "inactivo" });
    expect(result.current.soportado).toBe(true);

    let posicion: Awaited<ReturnType<typeof result.current.obtener>> = null;
    await act(async () => {
      posicion = await result.current.obtener();
    });

    expect(posicion).toEqual({ latitud: -33.45, longitud: -70.66, precisionMetros: 12.5 });
    expect(result.current.estado).toEqual({ tipo: "exito", posicion });
    const opciones = getCurrentPosition.mock.calls[0][2];
    expect(opciones).toEqual(OPCIONES_GEOLOCALIZACION);
    expect(opciones?.enableHighAccuracy).toBe(true);
    expect(opciones?.timeout).toBeGreaterThan(0);
  });

  it("muestra «buscando» mientras el navegador responde", async () => {
    let responder: Exito = () => undefined;
    simularGeolocalizacion((exito) => {
      responder = exito;
    });
    const { result } = renderHook(() => useGeolocalizacion());

    let promesa: Promise<unknown> = Promise.resolve();
    act(() => {
      promesa = result.current.obtener();
    });
    expect(result.current.estado).toEqual({ tipo: "buscando" });

    await act(async () => {
      responder({ coords: { latitude: 1, longitude: 2, accuracy: 3 } });
      await promesa;
    });
    expect(result.current.estado.tipo).toBe("exito");
  });

  it.each([
    [1, "permiso"],
    [2, "no-disponible"],
    [3, "tiempo"],
  ] as const)("traduce el código %i a un mensaje claro (%s)", async (code, error) => {
    simularGeolocalizacion((_exito, fallo) => fallo({ code, message: "x" }));
    const { result } = renderHook(() => useGeolocalizacion());

    let posicion: unknown = "sin llamar";
    await act(async () => {
      posicion = await result.current.obtener();
    });

    expect(posicion).toBeNull();
    expect(result.current.estado).toEqual({ tipo: "error", error, mensaje: MENSAJES_GEOLOCALIZACION[error] });
  });

  it("informa que el navegador no lo soporta (sin navigator.geolocation)", async () => {
    const { result } = renderHook(() => useGeolocalizacion());
    expect(result.current.soportado).toBe(false);

    let posicion: unknown = "sin llamar";
    await act(async () => {
      posicion = await result.current.obtener();
    });

    expect(posicion).toBeNull();
    expect(result.current.estado).toMatchObject({ tipo: "error", error: "no-soportado" });
    expect(MENSAJES_GEOLOCALIZACION["no-soportado"]).toMatch(/no permite obtener tu ubicación/);
  });

  it("trata como no soportado un navegador que lanza en vez de responder", async () => {
    simularGeolocalizacion(() => {
      throw new Error("Bloqueado por la política de permisos");
    });
    const { result } = renderHook(() => useGeolocalizacion());

    await act(async () => {
      await result.current.obtener();
    });
    expect(result.current.estado).toMatchObject({ tipo: "error", error: "no-soportado" });

    act(() => result.current.reiniciar());
    expect(result.current.estado).toEqual({ tipo: "inactivo" });
  });

  it("no actualiza el estado si el componente ya se desmontó", async () => {
    let responder: Exito = () => undefined;
    simularGeolocalizacion((exito) => {
      responder = exito;
    });
    const { result, unmount } = renderHook(() => useGeolocalizacion());

    let promesa: Promise<unknown> = Promise.resolve();
    act(() => {
      promesa = result.current.obtener();
    });
    unmount();
    responder({ coords: { latitude: 1, longitude: 2, accuracy: 3 } });

    await expect(promesa).resolves.toEqual({ latitud: 1, longitud: 2, precisionMetros: 3 });
    expect(result.current.estado).toEqual({ tipo: "buscando" });
  });
});
