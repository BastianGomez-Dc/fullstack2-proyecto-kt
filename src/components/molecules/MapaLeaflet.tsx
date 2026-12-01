// El CSS de Leaflet se importa solo aquí: viaja en el mismo fragmento diferido que el mapa
import "leaflet/dist/leaflet.css";
import {
  icon,
  latLng,
  latLngBounds,
  point,
  type LatLngBounds,
  type Map as MapaLeaflet,
  type Marker as MarcadorLeaflet,
} from "leaflet";
// Con un bundler, Leaflet no encuentra sus íconos por defecto (los busca relativos a su CSS):
// se importan explícitamente para que Vite los copie con hash y se pasan a cada marcador.
import iconoUrl from "leaflet/dist/images/marker-icon.png";
import iconoRetinaUrl from "leaflet/dist/images/marker-icon-2x.png";
import sombraUrl from "leaflet/dist/images/marker-shadow.png";
import { useEffect, useState } from "react";
import { Circle, MapContainer, Marker, Popup, TileLayer, useMap, useMapEvents } from "react-leaflet";
import { CENTRO_SANTIAGO } from "../../utils/evento";
import Icon from "../atoms/Icon";
import botones from "../organisms/Botones.module.css";
import type { MapaProps, PuntoMapa } from "./Mapa";
import styles from "./Mapa.module.css";

const ICONO = icon({
  iconUrl: iconoUrl,
  iconRetinaUrl: iconoRetinaUrl,
  shadowUrl: sombraUrl,
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  tooltipAnchor: [16, -28],
  shadowSize: [41, 41],
});

// Política de uso de los teselas de OpenStreetMap: la atribución es obligatoria y visible
export const TESELAS_OSM = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
export const ATRIBUCION_OSM =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

const ZOOM_INICIAL = 13;
const ZOOM_MAXIMO = 19;
const ZOOM_AJUSTE_MAXIMO = 17;
// Al escribir coordenadas a mano el punto cambia con cada tecla: se espera una pausa antes de mover la vista
const ESPERA_AJUSTE_EDICION_MS = 450;

const movimientoReducido = () =>
  typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Área que cubre el círculo de cada punto (el radio cuenta para encuadrar). */
function limitesDe(puntos: PuntoMapa[]): LatLngBounds | null {
  if (puntos.length === 0) return null;
  const limites = latLngBounds([]);
  for (const punto of puntos) limites.extend(latLng(punto.latitud, punto.longitud).toBounds(punto.radioMetros * 2));
  return limites;
}

interface AjusteProps {
  puntos: PuntoMapa[];
  seleccionadoId: PuntoMapa["id"] | null;
  editable: boolean;
  etiqueta: string;
}

/** Mantiene el mapa usable: tamaño al cambiar el contenedor, nombre accesible y encuadre de los puntos. */
function AjusteVista({ puntos, seleccionadoId, editable, etiqueta }: AjusteProps) {
  const mapa = useMap();

  // El contenedor de Leaflet es el elemento enfocable (flechas para mover, +/- para acercar)
  useEffect(() => {
    const contenedor = mapa.getContainer();
    contenedor.setAttribute("role", "region");
    contenedor.setAttribute("aria-label", etiqueta);
  }, [mapa, etiqueta]);

  // Si el panel cambia de ancho (diálogo, giro del teléfono), Leaflet debe recalcular o deja teselas grises
  useEffect(() => {
    if (typeof ResizeObserver === "undefined") return;
    const observador = new ResizeObserver(() => mapa.invalidateSize());
    observador.observe(mapa.getContainer());
    return () => observador.disconnect();
  }, [mapa]);

  // El encuadre se resume en 4 números: un arreglo nuevo con los mismos puntos no vuelve a mover la vista
  const seleccionado = puntos.find((punto) => punto.id === seleccionadoId);
  const objetivo = limitesDe(seleccionado ? [seleccionado] : puntos);
  const sur = objetivo?.getSouth();
  const oeste = objetivo?.getWest();
  const norte = objetivo?.getNorth();
  const este = objetivo?.getEast();

  useEffect(() => {
    if (sur === undefined || oeste === undefined || norte === undefined || este === undefined) return;
    const limites = latLngBounds([sur, oeste], [norte, este]);
    const opciones = { maxZoom: ZOOM_AJUSTE_MAXIMO, padding: point(24, 24), animate: !movimientoReducido() };
    if (!editable) {
      mapa.fitBounds(limites, opciones);
      return;
    }
    // Editando: solo se mueve la vista si el punto quedó fuera (tras escribir o usar el GPS), nunca tras un clic
    const temporizador = window.setTimeout(() => {
      if (!mapa.getBounds().contains(limites)) mapa.fitBounds(limites, opciones);
    }, ESPERA_AJUSTE_EDICION_MS);
    return () => window.clearTimeout(temporizador);
  }, [mapa, sur, oeste, norte, este, editable]);

  return null;
}

function ClicParaElegir({ onElegir }: { onElegir: (latitud: number, longitud: number) => void }) {
  useMapEvents({
    click: (evento) => {
      // wrap(): si el mapa dio la vuelta al mundo, la longitud vuelve a quedar entre -180 y 180
      const punto = evento.latlng.wrap();
      onElegir(punto.lat, punto.lng);
    },
  });
  return null;
}

const MapaLeafletComponente = ({
  puntos,
  etiqueta,
  seleccionadoId = null,
  onSeleccionar,
  onElegir,
  alto = "normal",
}: MapaProps) => {
  const [mapa, setMapa] = useState<MapaLeaflet | null>(null);
  const editable = onElegir !== undefined;
  const primero = puntos[0];
  // El centro y el zoom solo se leen al crear el mapa; después los ajusta AjusteVista
  const [centroInicial] = useState<[number, number]>(() =>
    primero ? [primero.latitud, primero.longitud] : [CENTRO_SANTIAGO.latitud, CENTRO_SANTIAGO.longitud],
  );

  const marcarCentro = () => {
    if (!mapa || !onElegir) return;
    const centro = mapa.getCenter().wrap();
    onElegir(centro.lat, centro.lng);
  };

  return (
    <div className={styles.mapa} data-editable={editable || undefined}>
      <div className={styles.lienzo} data-alto={alto}>
        <MapContainer
          ref={setMapa}
          className={styles.contenedor}
          center={centroInicial}
          zoom={primero ? 16 : ZOOM_INICIAL}
          maxZoom={ZOOM_MAXIMO}
          // La rueda del mouse desplaza la página, no el mapa (se acerca con los botones + / -)
          scrollWheelZoom={false}
        >
          <TileLayer url={TESELAS_OSM} attribution={ATRIBUCION_OSM} maxZoom={ZOOM_MAXIMO} />
          <AjusteVista puntos={puntos} seleccionadoId={seleccionadoId} editable={editable} etiqueta={etiqueta} />
          {editable && <ClicParaElegir onElegir={onElegir} />}
          {puntos.map((punto) => {
            const seleccionado = punto.id === seleccionadoId || editable;
            const posicion: [number, number] = [punto.latitud, punto.longitud];
            return (
              <Circle
                key={`radio-${punto.id}`}
                center={posicion}
                radius={punto.radioMetros}
                // Los colores salen de los tokens por CSS (el atributo SVG no entiende var())
                pathOptions={{ className: seleccionado ? styles.radioSeleccionado : styles.radio, weight: 2 }}
                // No captura clics: en edición, un clic dentro del círculo también mueve el punto
                interactive={false}
              />
            );
          })}
          {puntos.map((punto) => (
            <Marker
              key={`marcador-${punto.id}`}
              position={[punto.latitud, punto.longitud]}
              icon={ICONO}
              alt={punto.titulo}
              title={punto.titulo}
              draggable={editable}
              zIndexOffset={punto.id === seleccionadoId ? 1000 : 0}
              eventHandlers={{
                click: () => onSeleccionar?.(punto.id),
                dragend: (evento) => {
                  const nuevo = (evento.target as MarcadorLeaflet).getLatLng().wrap();
                  onElegir?.(nuevo.lat, nuevo.lng);
                },
              }}
            >
              {!editable && (
                <Popup>
                  <strong>{punto.titulo}</strong>
                  {punto.detalle && (
                    <>
                      <br />
                      {punto.detalle}
                    </>
                  )}
                </Popup>
              )}
            </Marker>
          ))}
        </MapContainer>
        {editable && <span className={styles.mira} aria-hidden="true" />}
      </div>

      {editable && (
        <div className={styles.barra}>
          <p>
            Haz clic en el mapa o arrastra el marcador. Con el teclado: enfoca el mapa, muévelo con las flechas,
            acerca o aleja con <kbd>+</kbd> y <kbd>-</kbd>, y marca el centro.
          </p>
          <button
            type="button"
            className={`${botones.boton} ${botones.secundario} ${botones.compacto}`}
            onClick={marcarCentro}
            disabled={!mapa}
          >
            <Icon nombre="ubicacion" tamano={16} />
            Marcar el centro del mapa
          </button>
        </div>
      )}
    </div>
  );
};

export default MapaLeafletComponente;
