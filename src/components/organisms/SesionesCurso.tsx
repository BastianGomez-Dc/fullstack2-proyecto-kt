import { useEffect, useId, useMemo, useRef, useState } from "react";
import { ApiError } from "../../api/client";
import type { Curso } from "../../api/cursos";
import { crearEvento, editarEvento, listarEventos, type Evento, type EventoRequest } from "../../api/eventos";
import { formatearFechaSesion, formatearHoraSesion, formatearMetros, ordenarEventos } from "../../utils/evento";
import Icon from "../atoms/Icon";
import Mapa, { type PuntoMapa } from "../molecules/Mapa";
import botones from "../atoms/Botones.module.css";
import SesionForm from "./SesionForm";
import styles from "./SesionesCurso.module.css";

interface SesionesCursoProps {
  curso: Curso;
  token: string;
  /** ADMINISTRADOR o COORDINADOR: crean y editan sesiones. El backend vuelve a validar el rol. */
  puedeGestionar: boolean;
  onCerrar: () => void;
  /** Mensaje de éxito para el aviso flotante de la página. */
  onAviso: (mensaje: string) => void;
}

type Carga = { tipo: "cargando" } | { tipo: "error"; mensaje: string } | { tipo: "listo"; eventos: Evento[] };

const FILAS_ESQUELETO = [1, 2];
const enteros = new Intl.NumberFormat("es-CL");

function mensajeDeError(error: unknown, predeterminado: string): string {
  return error instanceof ApiError ? error.message : predeterminado;
}

const describirCantidad = (cantidad: number) =>
  cantidad === 0 ? "Sin sesiones" : cantidad === 1 ? "1 sesión" : `${cantidad} sesiones`;

/** Sesiones (eventos) de un curso: listado, mapa con la ubicación y radio de cada una, y su formulario. */
const SesionesCurso = ({ curso, token, puedeGestionar, onCerrar, onAviso }: SesionesCursoProps) => {
  const idTitulo = useId();
  const [carga, setCarga] = useState<Carga>({ tipo: "cargando" });
  const [intento, setIntento] = useState(0);
  const [seleccionadoId, setSeleccionadoId] = useState<number | null>(null);
  // undefined: formulario cerrado · null: sesión nueva · Evento: edición
  const [eventoFormulario, setEventoFormulario] = useState<Evento | null | undefined>(undefined);
  const [guardando, setGuardando] = useState(false);
  const [errorGuardar, setErrorGuardar] = useState<string | null>(null);
  const seccionRef = useRef<HTMLElement>(null);
  const tituloRef = useRef<HTMLHeadingElement>(null);
  const mapaRef = useRef<HTMLDivElement>(null);

  const eventos = useMemo(() => (carga.tipo === "listo" ? carga.eventos : []), [carga]);

  useEffect(() => {
    // Si se cierra el panel (o se cambia de curso) antes de la respuesta, la petición se cancela
    const controlador = new AbortController();
    listarEventos(curso.id, token, controlador.signal)
      .then((lista) => setCarga({ tipo: "listo", eventos: lista }))
      .catch((error: unknown) => {
        if (!controlador.signal.aborted) {
          setCarga({ tipo: "error", mensaje: mensajeDeError(error, "No pudimos cargar las sesiones del curso.") });
        }
      });
    return () => controlador.abort();
  }, [curso.id, token, intento]);

  // Al abrir: el panel a la vista y el foco en su título, para que el lector de pantalla lo anuncie
  useEffect(() => {
    const movimientoReducido = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    seccionRef.current?.scrollIntoView({ behavior: movimientoReducido ? "auto" : "smooth", block: "start" });
    tituloRef.current?.focus({ preventScroll: true });
  }, []);

  const puntos = useMemo<PuntoMapa[]>(
    () =>
      eventos.map((evento) => ({
        id: evento.id,
        latitud: evento.latitud,
        longitud: evento.longitud,
        radioMetros: evento.radioMetros,
        titulo: evento.nombre,
        detalle: `${evento.recinto} · ${formatearFechaSesion(evento.fechaHora)}, ${formatearHoraSesion(evento.fechaHora)} h`,
      })),
    [eventos],
  );

  const reintentar = () => {
    setCarga({ tipo: "cargando" });
    setIntento((actual) => actual + 1);
  };

  const enfocarTitulo = () => {
    requestAnimationFrame(() => tituloRef.current?.focus());
  };

  const abrirFormulario = (evento: Evento | null) => {
    setErrorGuardar(null);
    setEventoFormulario(evento);
  };

  const cerrarFormulario = () => {
    setEventoFormulario(undefined);
    setErrorGuardar(null);
    enfocarTitulo();
  };

  const verEnMapa = (id: number) => {
    const nuevo = seleccionadoId === id ? null : id;
    setSeleccionadoId(nuevo);
    // En pantallas angostas el mapa queda arriba del listado: se lleva a la vista
    if (nuevo !== null) mapaRef.current?.scrollIntoView?.({ block: "nearest" });
  };

  const guardarSesion = async (datos: EventoRequest) => {
    setGuardando(true);
    setErrorGuardar(null);
    try {
      // El backend devuelve la sesión guardada: se actualiza la lista local sin volver a pedirla
      const guardada = eventoFormulario
        ? await editarEvento(curso.id, eventoFormulario.id, datos, token)
        : await crearEvento(curso.id, datos, token);
      setCarga((actual) => {
        const lista = actual.tipo === "listo" ? actual.eventos : [];
        const sinLaAnterior = lista.filter((evento) => evento.id !== guardada.id);
        return { tipo: "listo", eventos: ordenarEventos([...sinLaAnterior, guardada]) };
      });
      onAviso(
        eventoFormulario
          ? `Se guardaron los cambios de la sesión «${guardada.nombre}».`
          : `Se creó la sesión «${guardada.nombre}» en ${curso.titulo}.`,
      );
      setSeleccionadoId(guardada.id);
      setEventoFormulario(undefined);
      enfocarTitulo();
    } catch (error) {
      setErrorGuardar(mensajeDeError(error, "No pudimos guardar la sesión. Inténtalo de nuevo."));
    } finally {
      setGuardando(false);
    }
  };

  const formularioAbierto = eventoFormulario !== undefined && puedeGestionar;

  return (
    <section
      ref={seccionRef}
      className={styles.panel}
      aria-labelledby={idTitulo}
      aria-busy={carga.tipo === "cargando"}
    >
      <header className={styles.encabezado}>
        <div className={styles.encabezadoTexto}>
          <p className={styles.antetitulo}>
            <Icon nombre="ubicacion" tamano={14} />
            Sesiones del curso
          </p>
          <h2 id={idTitulo} ref={tituloRef} tabIndex={-1}>{curso.titulo}</h2>
          <p className={styles.subtitulo}>
            {carga.tipo === "listo" ? describirCantidad(eventos.length) : "Fecha, lugar y radio de asistencia"}
          </p>
        </div>
        {!formularioAbierto && (
          <div className={styles.encabezadoAcciones}>
            {puedeGestionar && carga.tipo === "listo" && eventos.length > 0 && (
              <button
                type="button"
                className={`${botones.boton} ${botones.primario}`}
                onClick={() => abrirFormulario(null)}
              >
                <Icon nombre="mas" tamano={18} />
                Nueva sesión
              </button>
            )}
            <button
              type="button"
              className={`${botones.boton} ${botones.secundario}`}
              onClick={onCerrar}
              aria-label={`Cerrar las sesiones de ${curso.titulo}`}
            >
              <Icon nombre="x" tamano={18} />
              Cerrar
            </button>
          </div>
        )}
      </header>

      {formularioAbierto ? (
        <SesionForm
          key={eventoFormulario?.id ?? "nueva"}
          evento={eventoFormulario}
          tituloCurso={curso.titulo}
          guardando={guardando}
          errorServidor={errorGuardar}
          onGuardar={guardarSesion}
          onCancelar={cerrarFormulario}
        />
      ) : carga.tipo === "cargando" ? (
        <>
          <p className="sr-only" role="status">Cargando sesiones…</p>
          <div className={styles.esqueletoLista} aria-hidden="true">
            {FILAS_ESQUELETO.map((fila) => (
              <div key={fila} className={styles.esqueletoTarjeta}>
                <span className={styles.esqueleto} data-ancho="titulo" />
                <span className={styles.esqueleto} />
                <span className={styles.esqueleto} data-ancho="corto" />
              </div>
            ))}
          </div>
        </>
      ) : carga.tipo === "error" ? (
        <div className={styles.error} role="alert">
          <Icon nombre="alerta" tamano={20} />
          <p>{carga.mensaje}</p>
          <button
            type="button"
            className={`${botones.boton} ${botones.secundario} ${botones.compacto}`}
            onClick={reintentar}
          >
            Reintentar
          </button>
        </div>
      ) : eventos.length === 0 ? (
        <div className={styles.vacio}>
          <span className={styles.vacioIcono} aria-hidden="true">
            <Icon nombre="ubicacion" tamano={28} />
          </span>
          <h3>Este curso aún no tiene sesiones</h3>
          <p>
            {puedeGestionar
              ? "Crea la primera y marca en el mapa dónde se realiza: la app la usará para validar la asistencia."
              : "Cuando se programen sesiones aparecerán aquí con su lugar en el mapa."}
          </p>
          {puedeGestionar && (
            <button
              type="button"
              className={`${botones.boton} ${botones.primario}`}
              onClick={() => abrirFormulario(null)}
            >
              <Icon nombre="mas" tamano={18} />
              Crear la primera sesión
            </button>
          )}
        </div>
      ) : (
        <div className={styles.contenido}>
          <div ref={mapaRef} className={styles.mapa}>
            <Mapa
              puntos={puntos}
              etiqueta={`Mapa de las sesiones de ${curso.titulo}`}
              seleccionadoId={seleccionadoId}
              onSeleccionar={(id) => setSeleccionadoId(typeof id === "number" ? id : null)}
            />
            <p className={styles.notaMapa}>
              El círculo es el radio en que la app acepta la asistencia por GPS.
            </p>
          </div>

          <ol className={styles.lista} aria-label={`Sesiones de ${curso.titulo}`}>
            {eventos.map((evento, indice) => {
              const seleccionada = evento.id === seleccionadoId;
              return (
                <li key={evento.id} className={styles.sesion} data-seleccionada={seleccionada || undefined}>
                  <div className={styles.sesionEncabezado}>
                    <span className={styles.numero} aria-hidden="true">{indice + 1}</span>
                    <h3>{evento.nombre}</h3>
                  </div>
                  <p className={styles.cuando}>
                    <Icon nombre="calendario" tamano={16} />
                    <time dateTime={new Date(evento.fechaHora).toISOString()}>
                      {formatearFechaSesion(evento.fechaHora)} · {formatearHoraSesion(evento.fechaHora)} h
                    </time>
                  </p>
                  <dl className={styles.datos}>
                    <div>
                      <dt>Recinto</dt>
                      <dd>{evento.recinto}</dd>
                    </div>
                    <div>
                      <dt>Dirección</dt>
                      <dd>{evento.direccion}</dd>
                    </div>
                    <div>
                      <dt>Cupos</dt>
                      <dd>
                        {enteros.format(evento.cuposMaximos)} · quórum {enteros.format(evento.quorumMinimo)}
                      </dd>
                    </div>
                    <div>
                      <dt>Radio de asistencia</dt>
                      <dd>{formatearMetros(evento.radioMetros)}</dd>
                    </div>
                  </dl>
                  <div className={styles.accionesSesion}>
                    <button
                      type="button"
                      className={`${botones.boton} ${botones.texto} ${botones.compacto}`}
                      onClick={() => verEnMapa(evento.id)}
                      aria-pressed={seleccionada}
                      aria-label={`Ver en el mapa: ${evento.nombre}`}
                    >
                      <Icon nombre="ubicacion" tamano={16} />
                      Ver en el mapa
                    </button>
                    {puedeGestionar && (
                      <button
                        type="button"
                        className={`${botones.boton} ${botones.texto} ${botones.compacto}`}
                        onClick={() => abrirFormulario(evento)}
                        aria-label={`Editar ${evento.nombre}`}
                      >
                        <Icon nombre="lapiz" tamano={16} />
                        Editar
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </section>
  );
};

export default SesionesCurso;
