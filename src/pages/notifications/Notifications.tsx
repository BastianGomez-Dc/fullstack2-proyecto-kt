import { useEffect, useState, type SubmitEvent } from "react";
import { useAuth } from "../../contexts/AuthContext";
import { enviarNotificacionManual, getHistorial, type HistorialResponse } from "../../api/notifications";
import { ROLES, type Rol } from "../../auth/roles";
import BotonEnvio from "../../components/molecules/BotonEnvio";
import useDocumentTitle from "../../hooks/useDocumentTitle";
import {
  describirDestinatarios,
  describirDispositivos,
  formatearFechaHora,
} from "../../utils/notificaciones";
import styles from "./Notifications.module.css";

// La ruta exige sesión y el rol ADMINISTRADOR (RequireAuth en App.tsx): aquí no se repite esa verificación
const Notifications = () => {
  const { token } = useAuth();
  const [titulo, setTitulo] = useState("");
  const [cuerpo, setCuerpo] = useState("");
  const [rolesSeleccionados, setRolesSeleccionados] = useState<Rol[]>([]);
  const [mensaje, setMensaje] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [errorValidacion, setErrorValidacion] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [historial, setHistorial] = useState<HistorialResponse | null>(null);
  const [errorHistorial, setErrorHistorial] = useState<string | null>(null);

  useDocumentTitle("Notificaciones");

  useEffect(() => {
    if (!token) return;

    let activo = true;
    void getHistorial(token)
      .then((resultado) => {
        if (activo) setHistorial(resultado);
      })
      .catch((e: unknown) => {
        if (activo) {
          setErrorHistorial(
            e instanceof Error ? e.message : "No pudimos cargar el historial de notificaciones.",
          );
        }
      });

    return () => {
      activo = false;
    };
  }, [token]);

  const enviar = async (evento: SubmitEvent<HTMLFormElement>) => {
    evento.preventDefault();
    setMensaje(null);
    setError(null);
    setErrorValidacion(null);

    if (!titulo.trim() || !cuerpo.trim()) {
      setErrorValidacion("Escribe un título y un cuerpo para la notificación.");
      return;
    }

    if (!token) {
      setError("Tu sesión no está disponible. Inicia sesión nuevamente.");
      return;
    }

    setEnviando(true);
    try {
      const respuesta = await enviarNotificacionManual(
        { titulo: titulo.trim(), cuerpo: cuerpo.trim(), roles: rolesSeleccionados },
        token,
      );
      setMensaje(respuesta.mensaje);
      setTitulo("");
      setCuerpo("");
      setRolesSeleccionados([]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No pudimos enviar la notificación.");
    } finally {
      setEnviando(false);
    }
  };

  return (
    <main id="contenido" className={styles.pagina}>
      <div className={`container ${styles.contenido}`}>
        <header className={styles.encabezado}>
          <p className={styles.antetitulo}>Administración</p>
          <h1>Notificaciones push</h1>
          <p>Envía avisos a todos los usuarios activos o a roles específicos.</p>
        </header>

        <div className={styles.grilla}>
          <section className={styles.tarjeta} aria-labelledby="tituloFormulario">
            <h2 id="tituloFormulario">Enviar notificación</h2>
            <form onSubmit={enviar}>
              <div className={styles.campo}>
                <label htmlFor="titulo">Título</label>
                <input
                  id="titulo"
                  name="titulo"
                  value={titulo}
                  onChange={(evento) => setTitulo(evento.target.value)}
                  placeholder="Ej.: Recordatorio de evento"
                  required
                  disabled={enviando}
                />
              </div>

              <div className={styles.campo}>
                <label htmlFor="cuerpo">Cuerpo del mensaje</label>
                <textarea
                  id="cuerpo"
                  name="cuerpo"
                  value={cuerpo}
                  onChange={(evento) => setCuerpo(evento.target.value)}
                  placeholder="Escribe el mensaje para los usuarios"
                  rows={5}
                  required
                  disabled={enviando}
                />
              </div>

              <fieldset className={styles.roles} disabled={enviando}>
                <legend>Roles destino</legend>
                <p>Deja todos los roles sin marcar para enviar a todos.</p>
                {ROLES.map((rol) => (
                  <label key={rol}>
                    <input
                      type="checkbox"
                      checked={rolesSeleccionados.includes(rol)}
                      onChange={() =>
                        setRolesSeleccionados((actuales) =>
                          actuales.includes(rol)
                            ? actuales.filter((seleccionado) => seleccionado !== rol)
                            : [...actuales, rol],
                        )
                      }
                    />
                    {rol}
                  </label>
                ))}
              </fieldset>

              {errorValidacion && <p className={styles.error} role="alert">{errorValidacion}</p>}
              {error && <p className={styles.error} role="alert">{error}</p>}
              {mensaje && <p className={styles.exito} role="status">{mensaje}</p>}

              <BotonEnvio
                texto="Enviar notificación"
                textoCargando="Enviando…"
                cargando={enviando}
              />
            </form>
          </section>

          <section className={styles.tarjeta} aria-labelledby="tituloHistorial">
            <h2 id="tituloHistorial">Historial</h2>
            <p className={styles.textoHistorial}>
              Historial de notificaciones enviadas desde el panel. Se actualiza al enviar una nueva.
            </p>
            {errorHistorial ? (
              <p className={styles.error} role="alert">{errorHistorial}</p>
            ) : historial === null ? (
              <p className={styles.estado} role="status">Cargando historial…</p>
            ) : historial.length === 0 ? (
              <p className={styles.estado}>Aún no hay notificaciones en el historial.</p>
            ) : (
              // Lista con utilidades de Tailwind; los colores y radios salen de los tokens de index.css
              <ul className="grid gap-3 m-0 p-0 list-none" aria-label="Notificaciones enviadas">
                {historial.map((item) => (
                  <li
                    key={item.id}
                    className="p-4 [overflow-wrap:anywhere] bg-[var(--color-superficie)] border border-[color:var(--color-borde)] rounded-[var(--radio-md)]"
                  >
                    <h3 className="text-base font-bold">{item.titulo}</h3>
                    <p className="mt-1 text-[0.9rem] leading-normal text-[var(--color-texto)]">{item.cuerpo}</p>
                    <p className="flex flex-wrap gap-x-3 gap-y-1 mt-2 text-[0.8125rem] text-[var(--color-texto-suave)]">
                      <time dateTime={item.enviadoEn}>{formatearFechaHora(item.enviadoEn)}</time>
                      <span>Para: {describirDestinatarios(item.roles)}</span>
                      <span>{describirDispositivos(item.dispositivosEnviados)}</span>
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </main>
  );
};

export default Notifications;
