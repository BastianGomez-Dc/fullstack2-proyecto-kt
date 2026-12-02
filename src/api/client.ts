// Por defecto la API va en el mismo origen bajo /api (en desarrollo, el proxy de Vite la reenvía al backend)
const BASE_URL = (import.meta.env?.VITE_API_BASE_URL ?? "/api").replace(/\/$/, "");

export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

const MENSAJES_ERROR: Record<number, string> = {
  400: "Revisa los datos enviados e intenta nuevamente.",
  401: "Sesión no válida o expirada. Inicia sesión nuevamente.",
  403: "No tienes permisos para realizar esta acción.",
  404: "No encontramos la información solicitada.",
  409: "No se pudo completar la operación por un conflicto.",
  502: "El servidor no pudo completar la operación. Inténtalo de nuevo.",
};

export interface ApiRequestOptions {
  method?: string;
  body?: unknown;
  /** Access token de Cognito. Con token, la petición lleva `Authorization: Bearer <token>`. */
  token?: string | null;
  /** Permite cancelar la petición, por ejemplo si el componente se desmonta. */
  signal?: AbortSignal;
}

type ManejadorTokenRechazado = (token: string) => void;

let alRechazarToken: ManejadorTokenRechazado | null = null;

/**
 * AuthContext registra aquí qué hacer cuando el backend responde 401 a una petición con token:
 * el token venció o Cognito lo revocó (por ejemplo, se cerró la sesión en otro dispositivo).
 */
export function configurarRechazoDeToken(manejador: ManejadorTokenRechazado | null): void {
  alRechazarToken = manejador;
}

// Única puerta de salida hacia el backend: todas las funciones de src/api pasan por aquí,
// y las que requieren sesión reciben el token y lo envían como Bearer.
export async function apiRequest<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const { method = "GET", body, token, signal } = options;
  const response = await fetch(`${BASE_URL}${path}`, {
    method,
    signal,
    headers: {
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });

  const data = (await response.json().catch(() => ({}))) as { error?: string };
  if (!response.ok) {
    if (response.status === 401 && token) alRechazarToken?.(token);
    throw new ApiError(
      response.status,
      data.error ?? MENSAJES_ERROR[response.status] ?? MENSAJES_ERROR[502],
    );
  }
  return data as T;
}
