import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Curso } from "../src/api/cursos";
import type { Evento } from "../src/api/eventos";
import type { MapaProps } from "../src/components/molecules/Mapa";

// Integración de la página de cursos con el panel de sesiones (se descarga aparte con React.lazy)
const mocks = vi.hoisted(() => ({
  useAuth: vi.fn(),
  listarCursos: vi.fn(),
  listarEventos: vi.fn(),
}));

vi.mock("../src/contexts/AuthContext", () => ({ useAuth: mocks.useAuth }));

vi.mock("../src/api/cursos", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/api/cursos")>()),
  listarCursos: mocks.listarCursos,
}));

vi.mock("../src/api/eventos", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/api/eventos")>()),
  listarEventos: mocks.listarEventos,
}));

vi.mock("../src/components/molecules/MapaLeaflet", () => ({
  default: ({ etiqueta }: MapaProps) => <div data-testid="mapa" aria-label={etiqueta} />,
}));

import Cursos from "../src/pages/cursos/Cursos";

const CURSO: Curso = {
  id: 7,
  titulo: "Huertos urbanos",
  descripcion: "Cultivo en espacios pequeños",
  areaTematica: "Medio ambiente",
  unidadVecinal: "UV 03",
  fechaInicio: "2027-03-01",
  fechaTermino: "2027-03-28",
  estado: "PLANIFICADO",
};

const EVENTO: Evento = {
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
};

const sesion = (rol: string) => ({
  token: "jwt-de-prueba",
  usuario: { id: "1", username: "ana", rol },
  isAuthenticated: true,
  isReady: true,
  isLoading: false,
  error: null,
  iniciarSesion: vi.fn(),
  cerrarSesion: vi.fn(),
});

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
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    callback(0);
    return 0;
  });
  mocks.listarCursos.mockResolvedValue([CURSO]);
  mocks.listarEventos.mockResolvedValue([EVENTO]);
});

const panelDeSesiones = async () => {
  const lista = await screen.findByRole("list", { name: "Sesiones de Huertos urbanos" });
  return lista.closest("section") as HTMLElement;
};

describe("Cursos → sesiones", () => {
  it("un voluntario abre las sesiones de un curso y solo puede consultarlas", async () => {
    const user = userEvent.setup();
    mocks.useAuth.mockReturnValue(sesion("VOLUNTARIO"));
    render(<Cursos />);

    await user.click(await screen.findByRole("button", { name: "Sesiones de Huertos urbanos" }));

    const panel = await panelDeSesiones();
    expect(mocks.listarEventos).toHaveBeenCalledWith(7, "jwt-de-prueba", expect.any(AbortSignal));
    expect(within(panel).getByText("lunes, 15 de marzo de 2027 · 18:30 h")).toBeInTheDocument();
    expect(await within(panel).findByTestId("mapa")).toHaveAccessibleName("Mapa de las sesiones de Huertos urbanos");
    expect(within(panel).queryByRole("button", { name: /nueva sesión/i })).not.toBeInTheDocument();
    expect(within(panel).queryByRole("button", { name: /^editar/i })).not.toBeInTheDocument();
  });

  it("un coordinador gestiona sesiones aunque no administre cursos", async () => {
    const user = userEvent.setup();
    mocks.useAuth.mockReturnValue(sesion("COORDINADOR"));
    render(<Cursos />);

    expect(await screen.findByText("Consulta los cursos activos y programa sus sesiones con su ubicación.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /nuevo curso/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Editar Huertos urbanos" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Sesiones de Huertos urbanos" }));
    const panel = await panelDeSesiones();
    expect(within(panel).getByRole("button", { name: /nueva sesión/i })).toBeInTheDocument();
    expect(within(panel).getByRole("button", { name: "Editar Sesión 1" })).toBeInTheDocument();
  });

  it("el administrador llega a las sesiones desde el detalle y cierra el panel", async () => {
    const user = userEvent.setup();
    mocks.useAuth.mockReturnValue(sesion("ADMINISTRADOR"));
    render(<Cursos />);

    await user.click(await screen.findByRole("button", { name: "Ver detalle de Huertos urbanos" }));
    const dialogo = screen.getByRole("dialog", { name: "Huertos urbanos" });
    await user.click(within(dialogo).getByRole("button", { name: /ver sesiones/i }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    const panel = await panelDeSesiones();
    expect(within(panel).getByRole("button", { name: /nueva sesión/i })).toBeInTheDocument();

    await user.click(within(panel).getByRole("button", { name: "Cerrar las sesiones de Huertos urbanos" }));
    expect(screen.queryByRole("list", { name: "Sesiones de Huertos urbanos" })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Cursos activos" })).toHaveFocus();
  });
});
