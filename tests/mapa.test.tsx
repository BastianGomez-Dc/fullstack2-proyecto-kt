import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import Mapa from "../src/components/molecules/Mapa";

const control = vi.hoisted(() => ({ fallar: false }));

// El fragmento diferido de Leaflet se simula: puede cargar bien o fallar (sin conexión, despliegue nuevo)
vi.mock("../src/components/molecules/MapaLeaflet", () => ({
  default: ({ etiqueta }: { etiqueta: string }) => {
    if (control.fallar) throw new Error("Failed to fetch dynamically imported module");
    return <div data-testid="mapa" aria-label={etiqueta} />;
  },
}));

const PUNTO = { id: 1, latitud: -33.4489, longitud: -70.6693, radioMetros: 100, titulo: "Sesión 1" };

describe("Mapa (carga diferida)", () => {
  it("reserva el espacio mientras descarga Leaflet y luego muestra el mapa", async () => {
    control.fallar = false;
    render(<Mapa puntos={[PUNTO]} etiqueta="Mapa de prueba" />);

    expect(screen.getByRole("status")).toHaveTextContent("Cargando mapa…");
    expect(await screen.findByTestId("mapa")).toHaveAccessibleName("Mapa de prueba");
  });

  it("si el mapa no carga, el formulario indica que se pueden escribir las coordenadas", async () => {
    control.fallar = true;
    const consola = vi.spyOn(console, "error").mockImplementation(() => undefined);
    render(<Mapa puntos={[]} etiqueta="Mapa de prueba" onElegir={vi.fn()} />);

    expect(await screen.findByRole("note")).toHaveTextContent(
      "No pudimos cargar el mapa. Escribe la latitud y la longitud en los campos de abajo.",
    );
    consola.mockRestore();
  });

  it("en el listado recuerda que la dirección sigue disponible", async () => {
    control.fallar = true;
    const consola = vi.spyOn(console, "error").mockImplementation(() => undefined);
    render(<Mapa puntos={[PUNTO]} etiqueta="Mapa de prueba" />);

    expect(await screen.findByRole("note")).toHaveTextContent("La dirección de cada sesión sigue disponible");
    consola.mockRestore();
  });
});
