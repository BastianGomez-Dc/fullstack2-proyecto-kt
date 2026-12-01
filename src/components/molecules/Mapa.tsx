import { Component, lazy, Suspense, type ReactNode } from "react";
import Icon from "../atoms/Icon";
import styles from "./Mapa.module.css";

export interface PuntoMapa {
  id: number | string;
  latitud: number;
  longitud: number;
  radioMetros: number;
  titulo: string;
  /** Texto secundario del globo (recinto, hora…). */
  detalle?: string;
}

export interface MapaProps {
  /** Puntos con su radio. En modo edición se espera a lo más uno. */
  puntos: PuntoMapa[];
  /** Nombre accesible del mapa, p. ej. «Mapa de las sesiones de Huertos urbanos». */
  etiqueta: string;
  seleccionadoId?: PuntoMapa["id"] | null;
  onSeleccionar?: (id: PuntoMapa["id"]) => void;
  /**
   * Activa el modo edición: un clic en el mapa, arrastrar el marcador o «Marcar el centro del mapa»
   * informan el nuevo punto. Los campos numéricos del formulario siguen siendo la alternativa sin mouse.
   */
  onElegir?: (latitud: number, longitud: number) => void;
  alto?: "normal" | "compacto";
}

// Leaflet (~150 KB con su CSS) solo se descarga cuando se muestra un mapa: la portada no lo carga
const cargarMapa = () => import("./MapaLeaflet");
const MapaLeaflet = lazy(cargarMapa);

/** Para adelantar la descarga al pasar el puntero o el foco por el botón que abre un mapa. */
export const precargarMapa = () => {
  void cargarMapa();
};

interface LimiteProps {
  children: ReactNode;
  alternativa: ReactNode;
}

// Si el código del mapa no se puede descargar (sin conexión, despliegue nuevo), la página sigue funcionando
class LimiteErrorMapa extends Component<LimiteProps, { fallo: boolean }> {
  state = { fallo: false };

  static getDerivedStateFromError() {
    return { fallo: true };
  }

  render() {
    return this.state.fallo ? this.props.alternativa : this.props.children;
  }
}

const Mapa = (props: MapaProps) => {
  const alto = props.alto ?? "normal";
  return (
    <LimiteErrorMapa
      alternativa={
        <div className={styles.reemplazo} data-alto={alto} role="note">
          <Icon nombre="sinConexion" tamano={22} />
          <p>
            No pudimos cargar el mapa.{" "}
            {props.onElegir
              ? "Escribe la latitud y la longitud en los campos de abajo."
              : "La dirección de cada sesión sigue disponible en el listado."}
          </p>
        </div>
      }
    >
      <Suspense
        fallback={
          <div className={styles.reemplazo} data-alto={alto} role="status">
            <Icon nombre="ubicacion" tamano={22} />
            <p>Cargando mapa…</p>
          </div>
        }
      >
        <MapaLeaflet {...props} alto={alto} />
      </Suspense>
    </LimiteErrorMapa>
  );
};

export default Mapa;
