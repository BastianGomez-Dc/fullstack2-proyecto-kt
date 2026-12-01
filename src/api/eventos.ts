import { ApiError, apiRequest } from "./client.ts";

// Eventos (sesiones) de un curso con su ubicación. La app Android valida la asistencia con el GPS
// del asistente contra latitud/longitud/radioMetros de cada sesión (VALIDO / FUERA_DE_RADIO /
// SIN_UBICACION) y el servidor recalcula la distancia: la web es donde se define DÓNDE ocurre.

/** Refleja el record `EventoDto` del backend. */
export interface Evento {
  id: number;
  proyectoId: number;
  nombre: string;
  /** Milisegundos epoch UTC. */
  fechaHora: number;
  cuposMaximos: number;
  quorumMinimo: number;
  recinto: string;
  direccion: string;
  latitud: number;
  longitud: number;
  radioMetros: number;
}

/** Refleja el record `EventoRequest`: se envía completo tanto al crear (POST) como al editar (PUT). */
export interface EventoRequest {
  nombre: string;
  fechaHora: number;
  cuposMaximos: number;
  quorumMinimo: number;
  recinto: string;
  direccion: string;
  latitud: number;
  longitud: number;
  radioMetros: number;
}

const CAMPOS_NUMERICOS = [
  "id",
  "proyectoId",
  "fechaHora",
  "cuposMaximos",
  "quorumMinimo",
  "latitud",
  "longitud",
  "radioMetros",
] as const;

/** El mapa falla con coordenadas que no son números: se valida la forma antes de usarla. */
export function esEvento(valor: unknown): valor is Evento {
  if (typeof valor !== "object" || valor === null) return false;
  const evento = valor as Record<string, unknown>;
  return (
    CAMPOS_NUMERICOS.every((campo) => typeof evento[campo] === "number" && Number.isFinite(evento[campo])) &&
    typeof evento.nombre === "string" &&
    typeof evento.recinto === "string" &&
    typeof evento.direccion === "string"
  );
}

const MENSAJE_FORMATO = "El servidor devolvió una sesión con formato inesperado.";

function comoEvento(respuesta: unknown): Evento {
  if (!esEvento(respuesta)) throw new ApiError(502, MENSAJE_FORMATO);
  return respuesta;
}

/** Sesiones del curso ordenadas por fecha. Cualquier usuario autenticado. */
export async function listarEventos(cursoId: number, token: string, signal?: AbortSignal): Promise<Evento[]> {
  const respuesta = await apiRequest<unknown>(`/cursos/${cursoId}/eventos`, { token, signal });
  if (!Array.isArray(respuesta) || !respuesta.every(esEvento)) {
    throw new ApiError(502, "El servidor devolvió las sesiones del curso con formato inesperado.");
  }
  return respuesta;
}

/** ADMINISTRADOR o COORDINADOR. 409 si el curso está finalizado. */
export async function crearEvento(cursoId: number, datos: EventoRequest, token: string): Promise<Evento> {
  return comoEvento(
    await apiRequest<unknown>(`/cursos/${cursoId}/eventos`, { method: "POST", body: datos, token }),
  );
}

/** ADMINISTRADOR o COORDINADOR. 404 si la sesión no pertenece al curso. */
export async function editarEvento(
  cursoId: number,
  eventoId: number,
  datos: EventoRequest,
  token: string,
): Promise<Evento> {
  return comoEvento(
    await apiRequest<unknown>(`/cursos/${cursoId}/eventos/${eventoId}`, { method: "PUT", body: datos, token }),
  );
}
