import { useCallback, useEffect, useRef, useState } from "react";

export type ErrorGeolocalizacion = "permiso" | "no-disponible" | "tiempo" | "no-soportado";

export interface PosicionGeografica {
  latitud: number;
  longitud: number;
  /** Radio de incertidumbre en metros que informa el navegador. */
  precisionMetros: number;
}

export type EstadoGeolocalizacion =
  | { tipo: "inactivo" }
  | { tipo: "buscando" }
  | { tipo: "exito"; posicion: PosicionGeografica }
  | { tipo: "error"; error: ErrorGeolocalizacion; mensaje: string };

/** Qué pasó y qué hacer, sin tecnicismos. */
export const MENSAJES_GEOLOCALIZACION: Record<ErrorGeolocalizacion, string> = {
  permiso:
    "No diste permiso para usar tu ubicación. Actívalo en la configuración del sitio (el ícono junto a la dirección web) o marca el punto en el mapa.",
  "no-disponible":
    "No pudimos determinar tu ubicación: el GPS o la red no están disponibles. Inténtalo de nuevo o marca el punto en el mapa.",
  tiempo:
    "Tu ubicación tardó demasiado en llegar. Inténtalo de nuevo (al aire libre el GPS responde mejor) o marca el punto en el mapa.",
  "no-soportado":
    "Este navegador no permite obtener tu ubicación. Marca el punto en el mapa o escribe las coordenadas.",
};

// Códigos de GeolocationPositionError (constantes del estándar; jsdom no define la clase)
const CODIGOS: Record<number, ErrorGeolocalizacion> = {
  1: "permiso",
  2: "no-disponible",
  3: "tiempo",
};

export const OPCIONES_GEOLOCALIZACION: PositionOptions = {
  enableHighAccuracy: true,
  timeout: 15_000,
  // Siempre una lectura nueva: quien está en el recinto quiere el punto donde está ahora
  maximumAge: 0,
};

/** La API solo existe en contextos seguros (HTTPS o localhost). */
function geolocalizacionDisponible(): boolean {
  return typeof navigator !== "undefined" && "geolocation" in navigator && Boolean(navigator.geolocation);
}

/**
 * Envuelve `navigator.geolocation.getCurrentPosition` (alta precisión y tiempo límite).
 * `obtener()` devuelve la posición o null; el estado sirve para mostrar el avance y el error.
 */
export function useGeolocalizacion(opciones: PositionOptions = OPCIONES_GEOLOCALIZACION) {
  const [estado, setEstado] = useState<EstadoGeolocalizacion>({ tipo: "inactivo" });
  const montado = useRef(true);

  useEffect(() => {
    montado.current = true;
    return () => {
      montado.current = false;
    };
  }, []);

  const actualizar = useCallback((nuevo: EstadoGeolocalizacion) => {
    if (montado.current) setEstado(nuevo);
  }, []);

  const fallar = useCallback(
    (error: ErrorGeolocalizacion) => actualizar({ tipo: "error", error, mensaje: MENSAJES_GEOLOCALIZACION[error] }),
    [actualizar],
  );

  const obtener = useCallback((): Promise<PosicionGeografica | null> => {
    if (!geolocalizacionDisponible()) {
      fallar("no-soportado");
      return Promise.resolve(null);
    }
    actualizar({ tipo: "buscando" });
    return new Promise((resolve) => {
      try {
        navigator.geolocation.getCurrentPosition(
          ({ coords }) => {
            const posicion = {
              latitud: coords.latitude,
              longitud: coords.longitude,
              precisionMetros: coords.accuracy,
            };
            actualizar({ tipo: "exito", posicion });
            resolve(posicion);
          },
          (error) => {
            fallar(CODIGOS[error.code] ?? "no-disponible");
            resolve(null);
          },
          opciones,
        );
      } catch {
        // Algunos navegadores lanzan en vez de llamar al callback de error (p. ej. políticas de permisos)
        fallar("no-soportado");
        resolve(null);
      }
    });
  }, [actualizar, fallar, opciones]);

  const reiniciar = useCallback(() => actualizar({ tipo: "inactivo" }), [actualizar]);

  return { estado, obtener, reiniciar, soportado: geolocalizacionDisponible() };
}

export default useGeolocalizacion;
