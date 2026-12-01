import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ComponentProps } from "react";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../src/api/client";
import type { Curso } from "../src/api/cursos";
import type { Evento } from "../src/api/eventos";
import type { MapaProps } from "../src/components/molecules/Mapa";
import SesionesCurso from "../src/components/organisms/SesionesCurso";

const mocks = vi.hoisted(() => ({
  listar: vi.fn(),
  crear: vi.fn(),
  editar: vi.fn(),
}));

// Se conserva la validación real (esEvento) y se simulan solo las llamadas HTTP
vi.mock("../src/api/eventos", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/api/eventos")>()),
  listarEventos: mocks.listar,
  crearEvento: mocks.crear,
  editarEvento: mocks.editar,
}));

// Leaflet no funciona en jsdom: el mapa diferido se reemplaza por un doble que expone sus props
vi.mock("../src/components/molecules/MapaLeaflet", () => ({
  default: ({ puntos, etiqueta, seleccionadoId, onSeleccionar, onElegir }: MapaProps) => (
    <div
      data-testid={onElegir ? "mapa-edicion" : "mapa"}
      aria-label={etiqueta}
      data-seleccionado={seleccionadoId ?? ""}
      data-puntos={JSON.stringify(puntos)}
    >
      {puntos.map((punto) => (
        <button key={punto.id} type="button" onClick={() => onSeleccionar?.(punto.id)}>
          Marcador {punto.titulo}
        </button>
      ))}
      {onElegir && (
        <button type="button" onClick={() => onElegir(-33.437, -70.65)}>
          Simular clic en el mapa
        </button>
      )}
    </div>
  ),
}));

const CURSO: Curso = {
  id: 7,
  titulo: "Huertos urbanos",
  descripcion: null,
  areaTematica: "Medio ambiente",
  unidadVecinal: "UV 03",
  fechaInicio: "2027-03-01",
  fechaTermino: "2027-03-28",
  estado: "PLANIFICADO",
};

const EVENTOS: Evento[] = [
  {
    id: 31,
    proyectoId: 7,
    nombre: "Sesión 1",
    fechaHora: Date.UTC(2027, 2, 15, 21, 30),
    cuposMaximos: 30,
    quorumMinimo: 10,
    recinto: "Sede vecinal UV 12",
    direccion: "Av. Matta 1234, Santiago",
    latitud: -33.4489,
    longitud: -70.6693,
    radioMetros: 150,
  },
  {
    id: 32,
    proyectoId: 7,
    nombre: "Sesión 2",
    fechaHora: Date.UTC(2027, 2, 22, 21, 30),
    cuposMaximos: 1500,
    quorumMinimo: 0,
    recinto: "Plaza Brasil",
    direccion: "Plaza Brasil s/n, Santiago",
    latitud: -33.4442,
    longitud: -70.6676,
    radioMetros: 1200,
  },
];

type Props = ComponentProps<typeof SesionesCurso>;

const renderPanel = (props: Partial<Props> = {}) => {
  const onCerrar = vi.fn();
  const onAviso = vi.fn();
  render(
    <SesionesCurso
      curso={CURSO}
      token="jwt-de-prueba"
      puedeGestionar={false}
      onCerrar={onCerrar}
      onAviso={onAviso}
      {...props}
    />,
  );
  return { onCerrar, onAviso };
};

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
  mocks.listar.mockResolvedValue(EVENTOS);
});

describe("SesionesCurso", () => {
  it("lista las sesiones con fecha y hora de Santiago, lugar, cupos y radio, y las ubica en el mapa", async () => {
    renderPanel();

    const lista = await screen.findByRole("list", { name: "Sesiones de Huertos urbanos" });
    expect(mocks.listar).toHaveBeenCalledWith(7, "jwt-de-prueba", expect.any(AbortSignal));
    expect(screen.getByRole("heading", { level: 2, name: "Huertos urbanos" })).toHaveFocus();
    expect(screen.getByText("2 sesiones")).toBeInTheDocument();

    const [primera, segunda] = within(lista).getAllByRole("listitem");
    expect(within(primera).getByRole("heading", { name: "Sesión 1" })).toBeInTheDocument();
    expect(primera).toHaveTextContent("lunes, 15 de marzo de 2027 · 18:30 h");
    expect(primera).toHaveTextContent("Sede vecinal UV 12");
    expect(primera).toHaveTextContent("Av. Matta 1234, Santiago");
    expect(primera).toHaveTextContent("30 · quórum 10");
    expect(primera).toHaveTextContent("150 m");
    expect(segunda).toHaveTextContent("1.500 · quórum 0");
    expect(segunda).toHaveTextContent("1.200 m");

    const mapa = await screen.findByTestId("mapa");
    expect(mapa).toHaveAccessibleName("Mapa de las sesiones de Huertos urbanos");
    expect(JSON.parse(mapa.getAttribute("data-puntos") ?? "[]")).toEqual([
      expect.objectContaining({ id: 31, latitud: -33.4489, longitud: -70.6693, radioMetros: 150, titulo: "Sesión 1" }),
      expect.objectContaining({ id: 32, radioMetros: 1200, titulo: "Sesión 2" }),
    ]);
  });

  it("a quien solo consulta no le muestra acciones de escritura", async () => {
    renderPanel({ puedeGestionar: false });

    await screen.findByRole("list", { name: "Sesiones de Huertos urbanos" });
    expect(screen.queryByRole("button", { name: /nueva sesión/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^editar/i })).not.toBeInTheDocument();
  });

  it("sincroniza la sesión elegida entre el listado y el mapa", async () => {
    const user = userEvent.setup();
    renderPanel();

    const boton = await screen.findByRole("button", { name: "Ver en el mapa: Sesión 2" });
    await user.click(boton);
    expect(boton).toHaveAttribute("aria-pressed", "true");
    expect(await screen.findByTestId("mapa")).toHaveAttribute("data-seleccionado", "32");

    await user.click(screen.getByRole("button", { name: "Marcador Sesión 1" }));
    expect(screen.getByTestId("mapa")).toHaveAttribute("data-seleccionado", "31");
    expect(boton).toHaveAttribute("aria-pressed", "false");
  });

  it("un coordinador crea una sesión: envía el EventoRequest y la agrega en orden", async () => {
    const user = userEvent.setup();
    const creada: Evento = {
      ...EVENTOS[0],
      id: 40,
      nombre: "Sesión 0 — Bienvenida",
      fechaHora: Date.UTC(2027, 2, 8, 21, 30),
      latitud: -33.437,
      longitud: -70.65,
    };
    mocks.crear.mockResolvedValue(creada);
    const { onAviso } = renderPanel({ puedeGestionar: true });

    await user.click(await screen.findByRole("button", { name: /nueva sesión/i }));
    expect(screen.getByRole("heading", { name: "Nueva sesión" })).toBeInTheDocument();
    // Mientras se edita, el listado y su mapa dejan lugar al formulario
    expect(screen.queryByRole("list", { name: /sesiones de/i })).not.toBeInTheDocument();

    await user.type(screen.getByLabelText(/nombre/i), "Sesión 0 — Bienvenida");
    fireEvent.change(screen.getByLabelText(/fecha y hora/i), { target: { value: "2027-03-08T18:30" } });
    await user.type(screen.getByLabelText(/cupos máximos/i), "30");
    await user.type(screen.getByLabelText(/recinto/i), "Sede vecinal UV 12");
    await user.type(screen.getByLabelText(/dirección/i), "Av. Matta 1234, Santiago");
    await user.click(await screen.findByRole("button", { name: "Simular clic en el mapa" }));
    await user.click(screen.getByRole("button", { name: /crear sesión/i }));

    await waitFor(() =>
      expect(mocks.crear).toHaveBeenCalledWith(
        7,
        {
          nombre: "Sesión 0 — Bienvenida",
          fechaHora: Date.UTC(2027, 2, 8, 21, 30),
          cuposMaximos: 30,
          quorumMinimo: 0,
          recinto: "Sede vecinal UV 12",
          direccion: "Av. Matta 1234, Santiago",
          latitud: -33.437,
          longitud: -70.65,
          radioMetros: 100,
        },
        "jwt-de-prueba",
      ),
    );
    expect(onAviso).toHaveBeenCalledWith("Se creó la sesión «Sesión 0 — Bienvenida» en Huertos urbanos.");
    const items = within(await screen.findByRole("list", { name: /sesiones de/i })).getAllByRole("listitem");
    expect(items.map((item) => within(item).getByRole("heading").textContent)).toEqual([
      "Sesión 0 — Bienvenida",
      "Sesión 1",
      "Sesión 2",
    ]);
    expect(screen.getByText("3 sesiones")).toBeInTheDocument();
    expect(await screen.findByTestId("mapa")).toHaveAttribute("data-seleccionado", "40");
  });

  it("edita una sesión con PUT y conserva su fecha si no se cambió", async () => {
    const user = userEvent.setup();
    mocks.editar.mockImplementation(async (_curso: number, id: number, datos: object) => ({
      ...EVENTOS[0],
      ...datos,
      id,
      proyectoId: 7,
    }));
    const { onAviso } = renderPanel({ puedeGestionar: true });

    await user.click(await screen.findByRole("button", { name: "Editar Sesión 1" }));
    expect(screen.getByLabelText(/fecha y hora/i)).toHaveValue("2027-03-15T18:30");
    await user.clear(screen.getByLabelText(/radio en metros/i));
    await user.type(screen.getByLabelText(/radio en metros/i), "60");
    await user.click(screen.getByRole("button", { name: /guardar cambios/i }));

    await waitFor(() =>
      expect(mocks.editar).toHaveBeenCalledWith(
        7,
        31,
        expect.objectContaining({ fechaHora: EVENTOS[0].fechaHora, radioMetros: 60, latitud: -33.4489 }),
        "jwt-de-prueba",
      ),
    );
    expect(onAviso).toHaveBeenCalledWith("Se guardaron los cambios de la sesión «Sesión 1».");
    expect(await screen.findByText("60 m")).toBeInTheDocument();
  });

  it("muestra el mensaje del backend si no se puede guardar y mantiene el formulario", async () => {
    const user = userEvent.setup();
    mocks.crear.mockRejectedValue(new ApiError(409, "No se pueden agregar eventos a un curso finalizado"));
    mocks.listar.mockResolvedValue([]);
    renderPanel({ puedeGestionar: true });

    await user.click(await screen.findByRole("button", { name: /crear la primera sesión/i }));
    await user.type(screen.getByLabelText(/nombre/i), "Sesión 1");
    fireEvent.change(screen.getByLabelText(/fecha y hora/i), { target: { value: "2027-03-15T18:30" } });
    await user.type(screen.getByLabelText(/cupos máximos/i), "30");
    await user.type(screen.getByLabelText(/recinto/i), "Sede");
    await user.type(screen.getByLabelText(/dirección/i), "Calle 1");
    await user.type(screen.getByLabelText(/latitud/i), "-33.45");
    await user.type(screen.getByLabelText(/longitud/i), "-70.66");
    await user.click(screen.getByRole("button", { name: /crear sesión/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent("No se pueden agregar eventos a un curso finalizado");
    expect(screen.getByRole("heading", { name: "Nueva sesión" })).toBeInTheDocument();
  });

  it("informa que no hay sesiones a quien solo consulta", async () => {
    mocks.listar.mockResolvedValue([]);
    renderPanel();

    expect(await screen.findByRole("heading", { name: "Este curso aún no tiene sesiones" })).toBeInTheDocument();
    expect(screen.getByText(/cuando se programen sesiones aparecerán aquí/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /crear la primera sesión/i })).not.toBeInTheDocument();
    expect(screen.getByText("Sin sesiones")).toBeInTheDocument();
  });

  it("muestra el error de carga y permite reintentar", async () => {
    const user = userEvent.setup();
    mocks.listar.mockRejectedValueOnce(new ApiError(404, "Curso no encontrado"));
    renderPanel();

    expect(await screen.findByRole("alert")).toHaveTextContent("Curso no encontrado");
    await user.click(screen.getByRole("button", { name: "Reintentar" }));

    expect(await screen.findByRole("list", { name: "Sesiones de Huertos urbanos" })).toBeInTheDocument();
    expect(mocks.listar).toHaveBeenCalledTimes(2);
  });

  it("se cierra con su botón", async () => {
    const user = userEvent.setup();
    const { onCerrar } = renderPanel();

    await user.click(screen.getByRole("button", { name: "Cerrar las sesiones de Huertos urbanos" }));
    expect(onCerrar).toHaveBeenCalledTimes(1);
  });
});
