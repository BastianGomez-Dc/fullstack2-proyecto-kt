import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { latLng, type LatLng } from "leaflet";
import { useEffect, type ReactNode, type Ref } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { MapaProps, PuntoMapa } from "../src/components/molecules/Mapa";
import MapaLeaflet, { ATRIBUCION_OSM, TESELAS_OSM } from "../src/components/molecules/MapaLeaflet";

// Leaflet necesita medir el DOM y descargar teselas: en jsdom se reemplaza react-leaflet por dobles
// que exponen sus props y un mapa falso con lo que usa el componente (encuadre, centro, eventos).
const falso = vi.hoisted(() => ({
  contenedor: null as HTMLDivElement | null,
  clic: undefined as ((evento: { latlng: LatLng }) => void) | undefined,
  centro: undefined as LatLng | undefined,
  contiene: true,
  fitBounds: undefined as unknown as ReturnType<typeof vi.fn>,
}));

const mapaFalso = {
  getContainer: () => falso.contenedor,
  invalidateSize: vi.fn(),
  fitBounds: (...args: unknown[]) => falso.fitBounds(...args),
  getBounds: () => ({ contains: () => falso.contiene }),
  getCenter: () => falso.centro,
};

vi.mock("react-leaflet", () => ({
  MapContainer: ({ children, className, ref }: { children: ReactNode; className?: string; ref?: Ref<unknown> }) => {
    useEffect(() => {
      if (typeof ref === "function") ref(mapaFalso);
    }, [ref]);
    return (
      <div data-testid="contenedor" className={className}>
        {children}
      </div>
    );
  },
  TileLayer: ({ url, attribution }: { url: string; attribution: string }) => (
    <div data-testid="teselas" data-url={url} data-atribucion={attribution} />
  ),
  Circle: ({ center, radius, pathOptions }: { center: number[]; radius: number; pathOptions?: { className?: string } }) => (
    <div data-testid="circulo" data-centro={center.join(",")} data-radio={radius} data-clase={pathOptions?.className} />
  ),
  Marker: ({
    position,
    alt,
    draggable,
    icon,
    eventHandlers,
    children,
  }: {
    position: number[];
    alt: string;
    draggable?: boolean;
    icon: { options: { iconUrl?: string; shadowUrl?: string } };
    eventHandlers?: { click?: () => void; dragend?: (evento: { target: { getLatLng: () => LatLng } }) => void };
    children?: ReactNode;
  }) => (
    <div
      data-testid="marcador"
      data-posicion={position.join(",")}
      data-arrastrable={String(Boolean(draggable))}
      data-icono={icon.options.iconUrl}
      data-sombra={icon.options.shadowUrl}
    >
      <button type="button" onClick={() => eventHandlers?.click?.()}>{alt}</button>
      <button
        type="button"
        onClick={() => eventHandlers?.dragend?.({ target: { getLatLng: () => latLng(-33.5, 289.3) } })}
      >
        Simular arrastre de {alt}
      </button>
      {children}
    </div>
  ),
  Popup: ({ children }: { children: ReactNode }) => <div data-testid="globo">{children}</div>,
  useMap: () => mapaFalso,
  useMapEvents: (handlers: { click?: (evento: { latlng: LatLng }) => void }) => {
    falso.clic = handlers.click;
    return mapaFalso;
  },
}));

const PUNTOS: PuntoMapa[] = [
  { id: 1, latitud: -33.4489, longitud: -70.6693, radioMetros: 150, titulo: "Sesión 1", detalle: "Sede UV 12" },
  { id: 2, latitud: -33.45, longitud: -70.6, radioMetros: 40, titulo: "Sesión 2" },
];

const renderMapa = (props: Partial<MapaProps> = {}) =>
  render(<MapaLeaflet puntos={PUNTOS} etiqueta="Mapa de las sesiones" {...props} />);

beforeEach(() => {
  falso.contenedor = document.createElement("div");
  falso.clic = undefined;
  falso.centro = latLng(-33.44, -70.65);
  falso.contiene = true;
  falso.fitBounds = vi.fn();
  vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: true })));
});

describe("MapaLeaflet", () => {
  it("usa las teselas de OpenStreetMap con la atribución obligatoria", () => {
    renderMapa();

    const teselas = screen.getByTestId("teselas");
    expect(teselas).toHaveAttribute("data-url", TESELAS_OSM);
    expect(TESELAS_OSM).toBe("https://tile.openstreetmap.org/{z}/{x}/{y}.png");
    expect(teselas).toHaveAttribute("data-atribucion", ATRIBUCION_OSM);
    expect(ATRIBUCION_OSM).toContain('href="https://www.openstreetmap.org/copyright"');
    expect(ATRIBUCION_OSM).toContain("OpenStreetMap</a> contributors");
  });

  it("dibuja un marcador con el ícono importado y un círculo con el radio de cada sesión", () => {
    renderMapa();

    const marcadores = screen.getAllByTestId("marcador");
    expect(marcadores).toHaveLength(2);
    expect(marcadores[0]).toHaveAttribute("data-posicion", "-33.4489,-70.6693");
    expect(marcadores[0].getAttribute("data-icono")).toMatch(/marker-icon\.png/);
    expect(marcadores[0].getAttribute("data-sombra")).toMatch(/marker-shadow\.png/);
    expect(marcadores[0]).toHaveAttribute("data-arrastrable", "false");

    const circulos = screen.getAllByTestId("circulo");
    expect(circulos.map((circulo) => circulo.getAttribute("data-radio"))).toEqual(["150", "40"]);
    expect(screen.getAllByTestId("globo")[0]).toHaveTextContent("Sesión 1Sede UV 12");
  });

  it("da nombre accesible al mapa y encuadra todas las sesiones", async () => {
    renderMapa();

    expect(falso.contenedor).toHaveAttribute("role", "region");
    expect(falso.contenedor).toHaveAttribute("aria-label", "Mapa de las sesiones");
    await waitFor(() => expect(falso.fitBounds).toHaveBeenCalledTimes(1));
    const [limites, opciones] = falso.fitBounds.mock.calls[0];
    expect(limites.contains(latLng(-33.4489, -70.6693))).toBe(true);
    expect(limites.contains(latLng(-33.45, -70.6))).toBe(true);
    // Con prefers-reduced-motion no se anima
    expect(opciones).toMatchObject({ animate: false });
    // Sin controles de edición en modo consulta
    expect(screen.queryByRole("button", { name: /marcar el centro/i })).not.toBeInTheDocument();
  });

  it("al elegir una sesión la destaca y acerca la vista a su círculo", async () => {
    const user = userEvent.setup();
    const onSeleccionar = vi.fn();
    const { rerender } = renderMapa({ onSeleccionar });

    await user.click(screen.getByRole("button", { name: "Sesión 2" }));
    expect(onSeleccionar).toHaveBeenCalledWith(2);

    rerender(<MapaLeaflet puntos={PUNTOS} etiqueta="Mapa de las sesiones" seleccionadoId={2} onSeleccionar={onSeleccionar} />);
    const circulos = screen.getAllByTestId("circulo");
    expect(circulos[1].getAttribute("data-clase")).not.toBe(circulos[0].getAttribute("data-clase"));
    await waitFor(() => expect(falso.fitBounds).toHaveBeenCalledTimes(2));
    const [limites] = falso.fitBounds.mock.calls[1];
    expect(limites.contains(latLng(-33.45, -70.6))).toBe(true);
    expect(limites.contains(latLng(-33.4489, -70.6693))).toBe(false);
  });

  it("en modo edición informa el punto al hacer clic, arrastrar o marcar el centro (longitud normalizada)", async () => {
    const user = userEvent.setup();
    const onElegir = vi.fn();
    renderMapa({ puntos: [PUNTOS[0]], onElegir });

    expect(screen.getByTestId("marcador")).toHaveAttribute("data-arrastrable", "true");

    // Clic en el mapa tras dar una vuelta al mundo: 289,35° equivale a -70,65°
    falso.clic?.({ latlng: latLng(-33.4, 289.35) });
    expect(onElegir).toHaveBeenLastCalledWith(-33.4, expect.closeTo(-70.65, 6));

    await user.click(screen.getByRole("button", { name: /simular arrastre/i }));
    expect(onElegir).toHaveBeenLastCalledWith(-33.5, expect.closeTo(-70.7, 6));

    await user.click(screen.getByRole("button", { name: /marcar el centro del mapa/i }));
    expect(onElegir).toHaveBeenLastCalledWith(-33.44, expect.closeTo(-70.65, 6));
  });

  it("en modo edición solo mueve la vista si el punto quedó fuera de ella", async () => {
    const { rerender } = renderMapa({ puntos: [PUNTOS[0]], onElegir: vi.fn() });
    // El punto está a la vista: no se reencuadra
    await new Promise((resolver) => setTimeout(resolver, 500));
    expect(falso.fitBounds).not.toHaveBeenCalled();

    falso.contiene = false;
    rerender(
      <MapaLeaflet puntos={[{ ...PUNTOS[0], latitud: -36.82 }]} etiqueta="Mapa de las sesiones" onElegir={vi.fn()} />,
    );
    await waitFor(() => expect(falso.fitBounds).toHaveBeenCalledTimes(1));
  });
});
