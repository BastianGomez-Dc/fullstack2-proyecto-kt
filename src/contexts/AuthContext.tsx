import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { configurarRechazoDeToken } from "../api/client";
import {
  cerrarSesionCognito,
  CognitoError,
  iniciarSesionCognito,
  obtenerSesion,
  type Sesion,
  type Usuario,
} from "../auth/cognito";

export interface AuthContextValue {
  /** Access token vigente (se envía como Bearer); null sin sesión. */
  token: string | null;
  usuario: Usuario | null;
  isAuthenticated: boolean;
  isReady: boolean;
  isLoading: boolean;
  error: string | null;
  iniciarSesion: (username: string, password: string) => Promise<boolean>;
  /** Revoca los tokens en Cognito (cierre global) y borra la sesión local, aunque no haya conexión. */
  cerrarSesion: () => Promise<void>;
}

export const MENSAJE_SESION_EXPIRADA =
  "Tu sesión expiró o se cerró en otro dispositivo. Inicia sesión nuevamente.";

/** El access token se renueva un minuto antes de vencer. */
const MARGEN_RENOVACION_MS = 60_000;
/** setTimeout no admite esperas mayores (~24,8 días): con más, se dispararía de inmediato. */
const ESPERA_MAXIMA_MS = 2_147_483_647;

const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (context === null) {
    throw new Error("useAuth debe usarse dentro de un AuthProvider.");
  }
  return context;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(null);
  const [usuario, setUsuario] = useState<Usuario | null>(null);
  const [expiraEn, setExpiraEn] = useState<number | null>(null);
  const [isReady, setIsReady] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Lo leen los manejadores asíncronos (401, temporizador) sin depender de un render
  const sesionActual = useRef<{ token: string | null; expiraEn: number | null }>({ token: null, expiraEn: null });
  const cierrePendiente = useRef<Promise<void> | null>(null);
  const renovacionPendiente = useRef<Promise<void> | null>(null);

  const aplicarSesion = useCallback((sesion: Sesion | null) => {
    sesionActual.current = { token: sesion?.token ?? null, expiraEn: sesion?.expiraEn ?? null };
    setToken(sesion?.token ?? null);
    setUsuario(sesion?.usuario ?? null);
    setExpiraEn(sesion?.expiraEn ?? null);
  }, []);

  /** La interfaz queda sin sesión al instante; la revocación en Cognito sigue en segundo plano. */
  const terminarSesion = useCallback(
    (mensaje: string | null): Promise<void> => {
      aplicarSesion(null);
      setError(mensaje);
      const cierre = cerrarSesionCognito();
      cierrePendiente.current = cierre;
      return cierre;
    },
    [aplicarSesion],
  );

  // Amplify guarda la sesión de Cognito en localStorage: al cargar la app se restaura
  useEffect(() => {
    let activo = true;
    void (async () => {
      try {
        const sesion = await obtenerSesion();
        if (activo && sesion) {
          aplicarSesion(sesion);
        }
      } catch {
        // Sin sesión válida: se queda como visitante
      } finally {
        if (activo) {
          setIsReady(true);
        }
      }
    })();

    return () => {
      activo = false;
    };
  }, [aplicarSesion]);

  /** Pide tokens nuevos con el refresh token; si Cognito lo rechaza (vencido o revocado), la sesión termina. */
  const renovarSesion = useCallback((): Promise<void> => {
    renovacionPendiente.current ??= obtenerSesion(true)
      .then((sesion) => (sesion ? aplicarSesion(sesion) : terminarSesion(MENSAJE_SESION_EXPIRADA)))
      .catch(() => terminarSesion(MENSAJE_SESION_EXPIRADA))
      .finally(() => {
        renovacionPendiente.current = null;
      });
    return renovacionPendiente.current;
  }, [aplicarSesion, terminarSesion]);

  // El token guardado en el estado no se renueva solo: se pide uno nuevo antes de que venza
  useEffect(() => {
    if (expiraEn === null) return;
    const espera = Math.min(Math.max(expiraEn - Date.now() - MARGEN_RENOVACION_MS, 0), ESPERA_MAXIMA_MS);
    const temporizador = window.setTimeout(() => void renovarSesion(), espera);
    return () => window.clearTimeout(temporizador);
  }, [expiraEn, renovarSesion]);

  // 401 del backend con el token vigente: si estaba por vencer se renueva; si no, Cognito lo revocó
  useEffect(() => {
    configurarRechazoDeToken((rechazado) => {
      const actual = sesionActual.current;
      // Respuesta a una petición hecha con un token que ya se reemplazó (o tras cerrar sesión)
      if (rechazado !== actual.token) return;
      const porVencer = actual.expiraEn !== null && actual.expiraEn - Date.now() <= MARGEN_RENOVACION_MS;
      void (porVencer ? renovarSesion() : terminarSesion(MENSAJE_SESION_EXPIRADA));
    });
    return () => configurarRechazoDeToken(null);
  }, [renovarSesion, terminarSesion]);

  const iniciarSesion = useCallback(
    async (username: string, password: string): Promise<boolean> => {
      setIsLoading(true);
      setError(null);
      try {
        // Si se acaba de cerrar sesión, se espera a que Amplify termine de borrar los tokens anteriores
        await cierrePendiente.current;
        const sesion = await iniciarSesionCognito(username, password);
        aplicarSesion(sesion);
        return true;
      } catch (e) {
        setError(
          e instanceof CognitoError
            ? e.message
            : "No pudimos conectar con el servidor de autenticación. Revisa tu conexión e intenta de nuevo.",
        );
        return false;
      } finally {
        setIsLoading(false);
      }
    },
    [aplicarSesion],
  );

  const cerrarSesion = useCallback(() => terminarSesion(null), [terminarSesion]);

  const isAuthenticated = token !== null;

  const value = useMemo<AuthContextValue>(
    () => ({
      token,
      usuario,
      isAuthenticated,
      isReady,
      isLoading,
      error,
      iniciarSesion,
      cerrarSesion,
    }),
    [token, usuario, isAuthenticated, isReady, isLoading, error, iniciarSesion, cerrarSesion],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
