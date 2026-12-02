import { useEffect, useId, useMemo, useRef, useState, type ReactNode, type SubmitEvent } from "react";
import type { Evento, EventoRequest } from "../../api/eventos";
import useGeolocalizacion from "../../hooks/useGeolocalizacion";
import {
  ETIQUETAS_CAMPO_EVENTO,
  LIMITES_EVENTO,
  ORDEN_CAMPOS_EVENTO,
  aEventoRequest,
  formatearCoordenada,
  formatearMetros,
  leerParCoordenadas,
  puntoDesdeValores,
  radioDesdeValor,
  validarEvento,
  valoresDesdeEvento,
  type CampoEvento,
} from "../../utils/evento";
import Icon from "../atoms/Icon";
import Dialogo from "../molecules/Dialogo";
import Mapa, { type PuntoMapa } from "../molecules/Mapa";
import botones from "../atoms/Botones.module.css";
// Mismo aspecto que el formulario de cursos: se reutilizan sus estilos de grupos, campos y mensajes
import formulario from "./CursoForm.module.css";
import styles from "./SesionForm.module.css";

interface SesionFormProps {
  /** null: sesión nueva. */
  evento: Evento | null;
  /** Título del curso, para dar contexto en el encabezado. */
  tituloCurso: string;
  guardando: boolean;
  /** Error devuelto por el backend al guardar; se muestra junto a los botones. */
  errorServidor: string | null;
  onGuardar: (datos: EventoRequest) => Promise<void>;
  onCancelar: () => void;
}

const SesionForm = ({ evento, tituloCurso, guardando, errorServidor, onGuardar, onCancelar }: SesionFormProps) => {
  const prefijo = useId();
  const idDe = (campo: CampoEvento) => `${prefijo}-${campo}`;
  const [iniciales] = useState(() => valoresDesdeEvento(evento));
  const [valores, setValores] = useState(iniciales);
  const [tocados, setTocados] = useState<Partial<Record<CampoEvento, true>>>({});
  const [intentosFallidos, setIntentosFallidos] = useState(0);
  const [confirmarDescarte, setConfirmarDescarte] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const resumenRef = useRef<HTMLDivElement>(null);
  const { estado: gps, obtener: obtenerUbicacion, reiniciar: reiniciarGps } = useGeolocalizacion();

  const esEdicion = evento !== null;
  // Derivados en cada render (son baratos): sin estado duplicado ni efectos que sincronizar
  const errores = validarEvento(valores);
  const camposConError = ORDEN_CAMPOS_EVENTO.filter((campo) => errores[campo]);
  const hayCambios = ORDEN_CAMPOS_EVENTO.some((campo) => valores[campo] !== iniciales[campo]);
  const radio = radioDesdeValor(valores.radioMetros);

  // El punto del mapa sigue a los campos (sin radio válido se dibuja solo el marcador)
  const punto = useMemo(() => puntoDesdeValores({ latitud: valores.latitud, longitud: valores.longitud }), [
    valores.latitud,
    valores.longitud,
  ]);
  const puntos = useMemo<PuntoMapa[]>(
    () => (punto ? [{ id: "sesion", ...punto, radioMetros: radio ?? 0, titulo: "Punto de la sesión (arrastrable)" }] : []),
    [punto, radio],
  );

  // Al abrir: llevar el formulario a la vista y dejar el foco en el primer campo
  useEffect(() => {
    const movimientoReducido = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    formRef.current?.scrollIntoView({ behavior: movimientoReducido ? "auto" : "smooth", block: "start" });
    document.getElementById(`${prefijo}-nombre`)?.focus({ preventScroll: true });
  }, [prefijo]);

  // Tras un envío con errores, el foco va al resumen, que enlaza cada campo inválido
  useEffect(() => {
    if (intentosFallidos > 0) resumenRef.current?.focus();
  }, [intentosFallidos]);

  /** Se valida al salir del campo, no mientras se escribe; tras un envío fallido se muestran todos. */
  const errorVisible = (campo: CampoEvento): string | undefined => {
    const error = errores[campo];
    if (!error) return undefined;
    return intentosFallidos > 0 || tocados[campo] ? error : undefined;
  };

  const actualizar = (campo: CampoEvento, valor: string) => {
    setValores((actuales) => ({ ...actuales, [campo]: valor }));
  };

  const marcarTocado = (campo: CampoEvento) => {
    setTocados((actuales) => (actuales[campo] ? actuales : { ...actuales, [campo]: true }));
  };

  const fijarCoordenadas = (latitud: number, longitud: number) => {
    setValores((actuales) => ({
      ...actuales,
      latitud: formatearCoordenada(latitud),
      longitud: formatearCoordenada(longitud),
    }));
  };

  /** Clic en el mapa, arrastre del marcador o «Marcar el centro del mapa». */
  const elegirEnMapa = (latitud: number, longitud: number) => {
    if (guardando) return;
    fijarCoordenadas(latitud, longitud);
    reiniciarGps();
  };

  /** Escribir o pegar una coordenada. Un par pegado («-33.4489, -70.6693») llena ambos campos. */
  const escribirCoordenada = (campo: "latitud" | "longitud", valor: string) => {
    const par = leerParCoordenadas(valor);
    if (par) fijarCoordenadas(par.latitud, par.longitud);
    else actualizar(campo, valor);
    reiniciarGps();
  };

  const usarMiUbicacion = async () => {
    const posicion = await obtenerUbicacion();
    if (posicion) fijarCoordenadas(posicion.latitud, posicion.longitud);
  };

  const propsCampo = (campo: CampoEvento, conAyuda = false) => {
    const error = errorVisible(campo);
    return {
      id: idDe(campo),
      "aria-invalid": error ? true : undefined,
      "aria-describedby": error ? `${idDe(campo)}-error` : conAyuda ? `${idDe(campo)}-ayuda` : undefined,
      onBlur: () => marcarTocado(campo),
    };
  };

  // Espacio fijo bajo cada campo: el error reemplaza a la ayuda sin empujar el resto del formulario
  const mensaje = (campo: CampoEvento, ayuda?: ReactNode) => {
    const error = errorVisible(campo);
    return error ? (
      <p className={formulario.mensaje} data-tipo="error" id={`${idDe(campo)}-error`} aria-live="polite">
        <Icon nombre="alerta" tamano={16} />
        {error}
      </p>
    ) : (
      <p className={formulario.mensaje} id={ayuda ? `${idDe(campo)}-ayuda` : undefined} aria-live="polite">
        {ayuda}
      </p>
    );
  };

  const contador = (campo: "nombre" | "recinto" | "direccion") => {
    const largo = valores[campo].length;
    const limite = LIMITES_EVENTO[campo];
    return (
      <span className={formulario.contador} data-cerca={largo >= limite * 0.9 || undefined} aria-hidden="true">
        {largo}/{limite}
      </span>
    );
  };

  const obligatorio = <span className={formulario.obligatorio} aria-hidden="true">*</span>;

  const guardar = async (envio: SubmitEvent<HTMLFormElement>) => {
    envio.preventDefault();
    if (guardando) return;
    if (camposConError.length > 0) {
      setIntentosFallidos((intentos) => intentos + 1);
      return;
    }
    await onGuardar(aEventoRequest(valores, evento));
  };

  const cancelar = () => {
    if (hayCambios) setConfirmarDescarte(true);
    else onCancelar();
  };

  const textoGps = (): { tipo?: "error" | "aviso" | "exito"; texto: ReactNode } => {
    switch (gps.tipo) {
      case "buscando":
        return { texto: "Buscando tu ubicación… Si el navegador lo pregunta, permite el acceso." };
      case "error":
        return { tipo: "error", texto: gps.mensaje };
      case "exito": {
        const precision = formatearMetros(Math.round(gps.posicion.precisionMetros));
        return radio !== null && gps.posicion.precisionMetros > radio
          ? {
              tipo: "aviso",
              texto: `Ubicación obtenida, pero con una precisión de ± ${precision}, mayor que el radio. Revisa el punto en el mapa.`,
            }
          : { tipo: "exito", texto: `Ubicación obtenida con una precisión de ± ${precision}.` };
      }
      default:
        return { texto: "Úsalo si estás en el recinto: el navegador te pedirá permiso para ver tu ubicación." };
    }
  };
  const estadoGps = textoGps();

  return (
    <>
      <form
        ref={formRef}
        className={formulario.formulario}
        onSubmit={guardar}
        noValidate
        aria-busy={guardando}
        aria-labelledby={`${prefijo}-encabezado`}
      >
        <header className={formulario.encabezado}>
          <span className={formulario.encabezadoIcono} aria-hidden="true">
            <Icon nombre={esEdicion ? "lapiz" : "calendario"} tamano={22} />
          </span>
          <div>
            <h3 id={`${prefijo}-encabezado`} className={styles.titulo}>
              {esEdicion ? "Editar sesión" : "Nueva sesión"}
            </h3>
            <p>
              {esEdicion ? (
                <>Estás editando <strong>{evento.nombre}</strong> de <strong>{tituloCurso}</strong>.</>
              ) : (
                <>Define cuándo y dónde se realiza una sesión de <strong>{tituloCurso}</strong>.</>
              )}
            </p>
          </div>
        </header>

        {intentosFallidos > 0 && camposConError.length > 0 && (
          <div ref={resumenRef} className={formulario.resumen} role="alert" tabIndex={-1}>
            <p className={formulario.resumenTitulo}>
              <Icon nombre="alerta" tamano={18} />
              Revisa {camposConError.length === 1 ? "1 campo" : `${camposConError.length} campos`} antes de guardar
            </p>
            <ul>
              {camposConError.map((campo) => (
                <li key={campo}>
                  <button type="button" onClick={() => document.getElementById(idDe(campo))?.focus()}>
                    {ETIQUETAS_CAMPO_EVENTO[campo]}: {errores[campo]}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Un solo fieldset deshabilita todo mientras se guarda */}
        <fieldset className={formulario.cuerpo} disabled={guardando}>
          <fieldset className={formulario.grupo}>
            <legend className={formulario.leyenda}>Sesión</legend>
            <div className={formulario.grilla}>
              <div className={`${formulario.campo} ${formulario.completo}`}>
                <div className={formulario.etiquetaFila}>
                  <label htmlFor={idDe("nombre")}>Nombre {obligatorio}</label>
                  {contador("nombre")}
                </div>
                <input
                  {...propsCampo("nombre")}
                  value={valores.nombre}
                  onChange={(e) => actualizar("nombre", e.target.value)}
                  maxLength={LIMITES_EVENTO.nombre}
                  required
                  autoComplete="off"
                  placeholder="Ej.: Sesión 1 — Introducción"
                />
                {mensaje("nombre")}
              </div>

              <div className={`${formulario.campo} ${formulario.completo}`}>
                <label htmlFor={idDe("fechaHora")}>Fecha y hora {obligatorio}</label>
                <input
                  {...propsCampo("fechaHora", true)}
                  className={styles.fechaHora}
                  type="datetime-local"
                  value={valores.fechaHora}
                  onChange={(e) => actualizar("fechaHora", e.target.value)}
                  required
                />
                {mensaje("fechaHora", "Hora de Chile continental (America/Santiago).")}
              </div>

              <div className={formulario.campo}>
                <label htmlFor={idDe("cuposMaximos")}>Cupos máximos {obligatorio}</label>
                <input
                  {...propsCampo("cuposMaximos", true)}
                  type="number"
                  inputMode="numeric"
                  min={LIMITES_EVENTO.cuposMin}
                  max={LIMITES_EVENTO.cuposMax}
                  step={1}
                  value={valores.cuposMaximos}
                  onChange={(e) => actualizar("cuposMaximos", e.target.value)}
                  required
                  placeholder="Ej.: 30"
                />
                {mensaje("cuposMaximos", "Personas que pueden inscribirse.")}
              </div>

              <div className={formulario.campo}>
                <label htmlFor={idDe("quorumMinimo")}>Quórum mínimo {obligatorio}</label>
                <input
                  {...propsCampo("quorumMinimo", true)}
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={leerCupos(valores.cuposMaximos)}
                  step={1}
                  value={valores.quorumMinimo}
                  onChange={(e) => actualizar("quorumMinimo", e.target.value)}
                  required
                />
                {mensaje("quorumMinimo", "Asistentes mínimos para realizarla; 0 si no se exige.")}
              </div>
            </div>
          </fieldset>

          <fieldset className={formulario.grupo}>
            <legend className={formulario.leyenda}>Lugar</legend>
            <div className={formulario.grilla}>
              <div className={`${formulario.campo} ${formulario.completo}`}>
                <div className={formulario.etiquetaFila}>
                  <label htmlFor={idDe("recinto")}>Recinto {obligatorio}</label>
                  {contador("recinto")}
                </div>
                <input
                  {...propsCampo("recinto")}
                  value={valores.recinto}
                  onChange={(e) => actualizar("recinto", e.target.value)}
                  maxLength={LIMITES_EVENTO.recinto}
                  required
                  autoComplete="off"
                  placeholder="Ej.: Sede vecinal UV 12"
                />
                {mensaje("recinto")}
              </div>

              <div className={`${formulario.campo} ${formulario.completo}`}>
                <div className={formulario.etiquetaFila}>
                  <label htmlFor={idDe("direccion")}>Dirección {obligatorio}</label>
                  {contador("direccion")}
                </div>
                <input
                  {...propsCampo("direccion")}
                  value={valores.direccion}
                  onChange={(e) => actualizar("direccion", e.target.value)}
                  maxLength={LIMITES_EVENTO.direccion}
                  required
                  autoComplete="street-address"
                  placeholder="Ej.: Av. Libertador Bernardo O'Higgins 1234, Santiago"
                />
                {mensaje("direccion")}
              </div>
            </div>
          </fieldset>

          <fieldset className={formulario.grupo} aria-describedby={`${prefijo}-ubicacion-intro`}>
            <legend className={formulario.leyenda}>Ubicación para validar la asistencia</legend>
            <p id={`${prefijo}-ubicacion-intro`} className={styles.intro}>
              La app SyncPass marca la asistencia como válida solo si el GPS del teléfono está dentro del
              círculo. Elige el punto en el mapa, usa tu ubicación o escribe las coordenadas.
            </p>

            <div className={styles.ubicacion}>
              <Mapa
                puntos={puntos}
                etiqueta="Mapa para elegir la ubicación de la sesión"
                onElegir={elegirEnMapa}
                alto="compacto"
              />

              <div className={styles.gps}>
                <button
                  type="button"
                  className={`${botones.boton} ${botones.secundario} ${botones.compacto}`}
                  onClick={() => void usarMiUbicacion()}
                  disabled={gps.tipo === "buscando"}
                  aria-busy={gps.tipo === "buscando"}
                  aria-describedby={`${prefijo}-gps`}
                >
                  {gps.tipo === "buscando" ? (
                    <span className={botones.spinner} aria-hidden="true" />
                  ) : (
                    <Icon nombre="ubicacion" tamano={16} />
                  )}
                  Usar mi ubicación
                </button>
                <p id={`${prefijo}-gps`} className={styles.estadoGps} data-tipo={estadoGps.tipo} aria-live="polite">
                  {estadoGps.tipo === "error" && <Icon nombre="alerta" tamano={16} />}
                  {estadoGps.tipo === "exito" && <Icon nombre="checkCirculo" tamano={16} />}
                  <span>{estadoGps.texto}</span>
                </p>
              </div>
            </div>

            <div className={formulario.grilla}>
              <div className={formulario.campo}>
                <label htmlFor={idDe("latitud")}>Latitud {obligatorio}</label>
                <input
                  {...propsCampo("latitud", true)}
                  inputMode="decimal"
                  value={valores.latitud}
                  onChange={(e) => escribirCoordenada("latitud", e.target.value)}
                  required
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="-33.448900"
                />
                {mensaje("latitud", "Entre -90 y 90. Puedes pegar «latitud, longitud» aquí.")}
              </div>

              <div className={formulario.campo}>
                <label htmlFor={idDe("longitud")}>Longitud {obligatorio}</label>
                <input
                  {...propsCampo("longitud", true)}
                  inputMode="decimal"
                  value={valores.longitud}
                  onChange={(e) => escribirCoordenada("longitud", e.target.value)}
                  required
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="-70.669300"
                />
                {mensaje("longitud", "Entre -180 y 180.")}
              </div>

              <div className={formulario.campo}>
                <label htmlFor={idDe("radioMetros")}>Radio en metros {obligatorio}</label>
                <input
                  {...propsCampo("radioMetros", true)}
                  type="number"
                  inputMode="numeric"
                  min={LIMITES_EVENTO.radioMin}
                  max={LIMITES_EVENTO.radioMax}
                  step={1}
                  value={valores.radioMetros}
                  onChange={(e) => actualizar("radioMetros", e.target.value)}
                  required
                />
                {mensaje("radioMetros", "Entre 10 y 5.000 m. Considera el tamaño del recinto y la precisión del GPS.")}
              </div>
            </div>
          </fieldset>
        </fieldset>

        {errorServidor && (
          <p className={formulario.errorServidor} role="alert">
            <Icon nombre="alerta" tamano={18} />
            {errorServidor}
          </p>
        )}

        <footer className={formulario.acciones}>
          <p className={formulario.nota}>
            <span className={formulario.obligatorio} aria-hidden="true">*</span> Campos obligatorios
          </p>
          <div className={formulario.botones}>
            <button
              type="button"
              className={`${botones.boton} ${botones.secundario}`}
              onClick={cancelar}
              disabled={guardando}
            >
              Cancelar
            </button>
            <button
              type="submit"
              className={`${botones.boton} ${botones.primario}`}
              disabled={guardando}
              aria-busy={guardando}
            >
              {guardando ? (
                <>
                  <span className={botones.spinner} aria-hidden="true" />
                  Guardando…
                </>
              ) : (
                <>
                  <Icon nombre="check" tamano={18} />
                  {esEdicion ? "Guardar cambios" : "Crear sesión"}
                </>
              )}
            </button>
          </div>
        </footer>
      </form>

      <Dialogo
        abierto={confirmarDescarte}
        titulo="¿Descartar los cambios?"
        onCerrar={() => setConfirmarDescarte(false)}
        acciones={
          <>
            <button
              type="button"
              className={`${botones.boton} ${botones.secundario}`}
              onClick={() => setConfirmarDescarte(false)}
            >
              Seguir editando
            </button>
            <button
              type="button"
              className={`${botones.boton} ${botones.peligro}`}
              onClick={() => {
                setConfirmarDescarte(false);
                onCancelar();
              }}
            >
              Descartar
            </button>
          </>
        }
      >
        <p>Lo que escribiste en el formulario de la sesión se perderá.</p>
      </Dialogo>
    </>
  );
};

/** Tope del quórum para el control numérico: los cupos si ya son válidos. */
function leerCupos(valor: string): number {
  const cupos = Number(valor);
  return Number.isInteger(cupos) && cupos >= LIMITES_EVENTO.cuposMin && cupos <= LIMITES_EVENTO.cuposMax
    ? cupos
    : LIMITES_EVENTO.cuposMax;
}

export default SesionForm;
