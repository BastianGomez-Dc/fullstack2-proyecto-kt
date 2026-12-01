import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ComponentProps } from "react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Evento } from "../src/api/eventos";
import type { MapaProps } from "../src/components/molecules/Mapa";
import SesionForm from "../src/components/organisms/SesionForm";

// Leaflet no funciona en jsdom: el mapa diferido se reemplaza por un doble que expone sus props
vi.mock("../src/components/molecules/MapaLeaflet", () => ({
  default: ({ puntos, onElegir, etiqueta }: MapaProps) => (
    <div data-testid="mapa" aria-label={etiqueta} data-puntos={JSON.stringify(puntos)}>
      {onElegir && (
        <button type="button" onClick={() => onElegir(-33.437123456, -70.650987654)}>
          Simular clic en el mapa
        </button>
      )}
    </div>
  ),
}));

const EVENTO: Evento = {
  id: 31,
  proyectoId: 7,
  nombre: "Sesión 1 — Introducción",
  // 15 de marzo de 2027 a las 18:30:45 en Santiago (UTC-3)
  fechaHora: Date.UTC(2027, 2, 15, 21, 30, 45),
  cuposMaximos: 30,
  quorumMinimo: 10,
  recinto: "Sede vecinal UV 12",
  direccion: "Av. Matta 1234, Santiago",
  latitud: -33.4489,
  longitud: -70.6693,
  radioMetros: 150,
};

type Props = ComponentProps<typeof SesionForm>;

const renderForm = (props: Partial<Props> = {}) =>
  render(
    <SesionForm
      evento={null}
      tituloCurso="Huertos urbanos"
      guardando={false}
      errorServidor={null}
      onGuardar={vi.fn()}
      onCancelar={vi.fn()}
      {...props}
    />,
  );

const puntosDelMapa = async () =>
  JSON.parse((await screen.findByTestId("mapa")).getAttribute("data-puntos") ?? "[]") as MapaProps["puntos"];

function simularGeolocalizacion(responder: (exito: PositionCallback, fallo: PositionErrorCallback) => void) {
  Object.defineProperty(window.navigator, "geolocation", {
    configurable: true,
    value: {
      getCurrentPosition: vi.fn((exito: PositionCallback, fallo: PositionErrorCallback) => responder(exito, fallo)),
    },
  });
}

// jsdom no implementa estas APIs; el formulario las usa al abrirse y en el diálogo de descarte
beforeAll(() => {
  Element.prototype.scrollIntoView = vi.fn();
  HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) {
    this.setAttribute("open", "");
  });
  HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) {
    this.removeAttribute("open");
  });
});

beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: true })));
});

afterEach(() => {
  Reflect.deleteProperty(window.navigator, "geolocation");
});

describe("SesionForm", () => {
  it("valida los campos obligatorios y no llama a onGuardar", async () => {
    const user = userEvent.setup();
    const onGuardar = vi.fn();
    renderForm({ onGuardar });

    expect(screen.getByLabelText(/nombre/i)).toHaveFocus();
    await user.click(screen.getByRole("button", { name: /crear sesión/i }));

    const resumen = await screen.findByRole("alert");
    expect(resumen).toHaveTextContent(/revisa 7 campos antes de guardar/i);
    expect(within(resumen).getByRole("button", { name: /latitud: marca el punto en el mapa/i })).toBeInTheDocument();
    expect(screen.getByText("Escribe el nombre de la sesión.")).toBeInTheDocument();
    expect(screen.getByText("Elige la fecha y la hora de la sesión.")).toBeInTheDocument();
    expect(onGuardar).not.toHaveBeenCalled();

    // El resumen lleva al campo con el error
    await user.click(within(resumen).getByRole("button", { name: /latitud/i }));
    expect(screen.getByLabelText(/latitud/i)).toHaveFocus();
  });

  it("convierte la fecha de Santiago a epoch y envía el EventoRequest completo con el punto del mapa", async () => {
    const user = userEvent.setup();
    const onGuardar = vi.fn().mockResolvedValue(undefined);
    renderForm({ onGuardar });

    await user.type(screen.getByLabelText(/nombre/i), "  Sesión 1  ");
    fireEvent.change(screen.getByLabelText(/fecha y hora/i), { target: { value: "2027-03-15T18:30" } });
    await user.type(screen.getByLabelText(/cupos máximos/i), "25");
    await user.clear(screen.getByLabelText(/quórum mínimo/i));
    await user.type(screen.getByLabelText(/quórum mínimo/i), "8");
    await user.type(screen.getByLabelText(/recinto/i), "Sede vecinal UV 12");
    await user.type(screen.getByLabelText(/dirección/i), "Av. Matta 1234, Santiago");
    await user.click(await screen.findByRole("button", { name: "Simular clic en el mapa" }));
    await user.clear(screen.getByLabelText(/radio en metros/i));
    await user.type(screen.getByLabelText(/radio en metros/i), "80");

    expect(screen.getByLabelText(/latitud/i)).toHaveValue("-33.437123");
    expect(screen.getByLabelText(/longitud/i)).toHaveValue("-70.650988");
    expect(await puntosDelMapa()).toEqual([
      expect.objectContaining({ latitud: -33.437123, longitud: -70.650988, radioMetros: 80 }),
    ]);

    await user.click(screen.getByRole("button", { name: /crear sesión/i }));

    await waitFor(() =>
      expect(onGuardar).toHaveBeenCalledWith({
        nombre: "Sesión 1",
        fechaHora: Date.UTC(2027, 2, 15, 21, 30),
        cuposMaximos: 25,
        quorumMinimo: 8,
        recinto: "Sede vecinal UV 12",
        direccion: "Av. Matta 1234, Santiago",
        latitud: -33.437123,
        longitud: -70.650988,
        radioMetros: 80,
      }),
    );
  });

  it("permite fijar la ubicación solo con el teclado: coordenadas escritas o pegadas", async () => {
    const user = userEvent.setup();
    renderForm();

    expect(await puntosDelMapa()).toEqual([]);
    await user.type(screen.getByLabelText(/latitud/i), "-33,45");
    await user.type(screen.getByLabelText(/longitud/i), "-70.66");
    expect(await puntosDelMapa()).toEqual([expect.objectContaining({ latitud: -33.45, longitud: -70.66, radioMetros: 100 })]);

    // Un par copiado de un mapa («lat, lng») llena ambos campos
    await user.clear(screen.getByLabelText(/latitud/i));
    await user.click(screen.getByLabelText(/latitud/i));
    await user.paste("-33.4372, -70.6506");
    expect(screen.getByLabelText(/latitud/i)).toHaveValue("-33.437200");
    expect(screen.getByLabelText(/longitud/i)).toHaveValue("-70.650600");
  });

  it("rechaza un quórum mayor que los cupos al salir del campo", async () => {
    const user = userEvent.setup();
    renderForm();

    await user.type(screen.getByLabelText(/cupos máximos/i), "20");
    await user.clear(screen.getByLabelText(/quórum mínimo/i));
    await user.type(screen.getByLabelText(/quórum mínimo/i), "25");
    await user.tab();

    expect(await screen.findByText("El quórum mínimo no puede superar los cupos máximos (20).")).toBeInTheDocument();
    expect(screen.getByLabelText(/quórum mínimo/i)).toHaveAttribute("aria-invalid", "true");
  });

  it("«Usar mi ubicación» completa las coordenadas e informa la precisión", async () => {
    const user = userEvent.setup();
    simularGeolocalizacion((exito) =>
      exito({ coords: { latitude: -33.4501239, longitude: -70.6612345, accuracy: 18.4 } } as GeolocationPosition),
    );
    renderForm();

    await user.click(screen.getByRole("button", { name: /usar mi ubicación/i }));

    expect(await screen.findByText("Ubicación obtenida con una precisión de ± 18 m.")).toBeInTheDocument();
    expect(screen.getByLabelText(/latitud/i)).toHaveValue("-33.450124");
    expect(screen.getByLabelText(/longitud/i)).toHaveValue("-70.661235");
  });

  it("advierte si la precisión del GPS es peor que el radio", async () => {
    const user = userEvent.setup();
    simularGeolocalizacion((exito) =>
      exito({ coords: { latitude: -33.45, longitude: -70.66, accuracy: 350 } } as GeolocationPosition),
    );
    renderForm();

    await user.click(screen.getByRole("button", { name: /usar mi ubicación/i }));
    expect(await screen.findByText(/precisión de ± 350 m, mayor que el radio/)).toBeInTheDocument();
  });

  it("explica el permiso denegado sin tocar las coordenadas", async () => {
    const user = userEvent.setup();
    simularGeolocalizacion((_exito, fallo) =>
      fallo?.({ code: 1, message: "User denied Geolocation" } as GeolocationPositionError),
    );
    renderForm();

    await user.click(screen.getByRole("button", { name: /usar mi ubicación/i }));

    expect(await screen.findByText(/no diste permiso para usar tu ubicación/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/latitud/i)).toHaveValue("");
  });

  it("precarga la sesión en hora de Santiago y conserva la fecha exacta si no se cambia", async () => {
    const user = userEvent.setup();
    const onGuardar = vi.fn().mockResolvedValue(undefined);
    renderForm({ evento: EVENTO, onGuardar });

    expect(screen.getByRole("heading", { name: "Editar sesión" })).toBeInTheDocument();
    expect(screen.getByLabelText(/fecha y hora/i)).toHaveValue("2027-03-15T18:30");
    expect(screen.getByLabelText(/latitud/i)).toHaveValue("-33.448900");
    expect(screen.getByLabelText(/radio en metros/i)).toHaveValue(150);

    await user.clear(screen.getByLabelText(/nombre/i));
    await user.type(screen.getByLabelText(/nombre/i), "Sesión 1 — Reprogramada");
    await user.click(screen.getByRole("button", { name: /guardar cambios/i }));

    await waitFor(() =>
      expect(onGuardar).toHaveBeenCalledWith(
        expect.objectContaining({ nombre: "Sesión 1 — Reprogramada", fechaHora: EVENTO.fechaHora, radioMetros: 150 }),
      ),
    );
  });

  it("muestra el error del backend y deshabilita el formulario mientras guarda", () => {
    const { rerender } = renderForm({ errorServidor: "No se pueden agregar eventos a un curso finalizado" });
    expect(screen.getByRole("alert")).toHaveTextContent("No se pueden agregar eventos a un curso finalizado");

    rerender(
      <SesionForm
        evento={null}
        tituloCurso="Huertos urbanos"
        guardando
        errorServidor={null}
        onGuardar={vi.fn()}
        onCancelar={vi.fn()}
      />,
    );
    expect(screen.getByRole("button", { name: /guardando/i })).toBeDisabled();
    expect(screen.getByLabelText(/nombre/i)).toBeDisabled();
    expect(screen.getByRole("button", { name: /usar mi ubicación/i })).toBeDisabled();
  });

  it("pide confirmación antes de descartar lo escrito", async () => {
    const user = userEvent.setup();
    const onCancelar = vi.fn();
    renderForm({ onCancelar });

    await user.type(screen.getByLabelText(/nombre/i), "Borrador");
    await user.click(screen.getByRole("button", { name: /cancelar/i }));
    expect(onCancelar).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: /descartar/i }));
    expect(onCancelar).toHaveBeenCalledTimes(1);
  });
});
