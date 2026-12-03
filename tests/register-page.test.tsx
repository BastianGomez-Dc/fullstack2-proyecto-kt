import type { ReactNode } from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  registrarUsuario: vi.fn(),
  confirmarRegistro: vi.fn(),
  reenviarCodigo: vi.fn(),
  mensajeDeRegistro: vi.fn((error: unknown) => (error instanceof Error ? error.message : "Error")),
  useSearch: vi.fn(() => ""),
}));

vi.mock("wouter", () => ({
  Link: ({ children, href }: { children?: ReactNode; href?: string }) => <a href={href}>{children}</a>,
  useSearch: mocks.useSearch,
}));

vi.mock("../src/api/registro", () => ({
  registrarUsuario: mocks.registrarUsuario,
  confirmarRegistro: mocks.confirmarRegistro,
  reenviarCodigo: mocks.reenviarCodigo,
  mensajeDeRegistro: mocks.mensajeDeRegistro,
}));

vi.mock("../src/components/templates/AuthLayout", () => ({
  default: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
}));

import Register from "../src/pages/register/Register";

const VALIDOS = {
  nombre: "Ana Muñoz",
  correo: "ana@syncpass.cl",
  telefono: "+56 9 1234 5678",
  password: "Clave#2026",
};

async function llenarFormulario(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText(/nombre completo/i), VALIDOS.nombre);
  await user.type(screen.getByLabelText(/correo electrónico/i), VALIDOS.correo);
  await user.type(screen.getByLabelText(/teléfono/i), VALIDOS.telefono);
  await user.type(screen.getByLabelText("Contraseña", { selector: "input" }), VALIDOS.password);
  await user.type(screen.getByLabelText(/confirmar contraseña/i), VALIDOS.password);
}

describe("Register (página)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.useSearch.mockReturnValue("");
    mocks.registrarUsuario.mockResolvedValue({ nombre: "Ana", rol: "BENEFICIARIO" });
    mocks.confirmarRegistro.mockResolvedValue(undefined);
    mocks.reenviarCodigo.mockResolvedValue(undefined);
  });

  it("muestra errores cuando no se escribe ningún campo", async () => {
    const user = userEvent.setup();
    render(<Register />);

    await user.click(screen.getByRole("button", { name: /crear cuenta/i }));

    expect(await screen.findByText("Escribe tu nombre.")).toBeInTheDocument();
    expect(screen.getByText("Escribe tu correo.")).toBeInTheDocument();
    expect(screen.getByText("Escribe tu teléfono.")).toBeInTheDocument();
    expect(screen.getByText("Crea una contraseña.")).toBeInTheDocument();
    expect(screen.getByText("Repite la contraseña.")).toBeInTheDocument();
    expect(mocks.registrarUsuario).not.toHaveBeenCalled();
  });

  it("valida formatos, longitud, requisitos de contraseña y coincidencia", async () => {
    const user = userEvent.setup();
    render(<Register />);

    await user.type(screen.getByLabelText(/nombre completo/i), "An");
    await user.type(screen.getByLabelText(/correo electrónico/i), "correo-malo");
    await user.type(screen.getByLabelText(/teléfono/i), "123");
    await user.type(screen.getByLabelText("Contraseña", { selector: "input" }), "abc");
    await user.type(screen.getByLabelText(/confirmar contraseña/i), "otra");
    await user.click(screen.getByRole("button", { name: /crear cuenta/i }));

    expect(await screen.findByText("Usa al menos 3 letras.")).toBeInTheDocument();
    expect(screen.getByText("Formato esperado: nombre@correo.cl")).toBeInTheDocument();
    expect(screen.getByText("Formato esperado: +56 9 1234 5678")).toBeInTheDocument();
    expect(screen.getByText("Aún no cumple los requisitos.")).toBeInTheDocument();
    expect(screen.getByText("Las contraseñas no coinciden.")).toBeInTheDocument();
  });

  it("revalida al escribir y permite mostrar u ocultar la contraseña", async () => {
    const user = userEvent.setup();
    render(<Register />);

    const contrasena = screen.getByLabelText("Contraseña", { selector: "input" });
    await user.type(contrasena, "abc");
    await user.tab();
    expect(await screen.findByText("Aún no cumple los requisitos.")).toBeInTheDocument();

    await user.clear(contrasena);
    await user.type(contrasena, VALIDOS.password);
    await user.click(screen.getByRole("button", { name: /mostrar contraseña/i }));
    expect(screen.getByLabelText("Contraseña", { selector: "input" })).toHaveAttribute("type", "text");
    expect(screen.getByRole("button", { name: /ocultar contraseña/i })).toBeInTheDocument();
  });

  it("registra y pasa a la verificación con el correo del formulario", async () => {
    const user = userEvent.setup();
    render(<Register />);
    await llenarFormulario(user);

    await user.click(screen.getByRole("button", { name: /crear cuenta/i }));

    await waitFor(() => expect(mocks.registrarUsuario).toHaveBeenCalledTimes(1));
    expect(await screen.findByRole("heading", { name: /verifica tu correo/i })).toBeInTheDocument();
    expect(screen.getByText(/enviamos un código de 6 dígitos a/i)).toBeInTheDocument();
    expect(screen.queryByLabelText(/correo electrónico/i)).not.toBeInTheDocument();
  });

  it("muestra el error del servidor al fallar el registro", async () => {
    mocks.registrarUsuario.mockRejectedValue(new Error("Ya existe una cuenta con ese email"));
    const user = userEvent.setup();
    render(<Register />);
    await llenarFormulario(user);

    await user.click(screen.getByRole("button", { name: /crear cuenta/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Ya existe una cuenta con ese email");
  });

  it("valida el correo y el código de 6 dígitos antes de confirmar", async () => {
    mocks.useSearch.mockReturnValue("?confirmar=1");
    const user = userEvent.setup();
    render(<Register />);

    await user.click(screen.getByRole("button", { name: /confirmar cuenta/i }));
    expect(await screen.findByText("Escribe tu correo.")).toBeInTheDocument();

    await user.type(screen.getByLabelText(/correo electrónico/i), "ana@syncpass.cl");
    await user.type(screen.getByLabelText(/código de verificación/i), "123");
    await user.click(screen.getByRole("button", { name: /confirmar cuenta/i }));
    expect(await screen.findByText(/el código tiene 6 dígitos/i)).toBeInTheDocument();
    expect(mocks.confirmarRegistro).not.toHaveBeenCalled();
  });

  it("confirma la cuenta, muestra el nombre y permite volver al registro", async () => {
    const user = userEvent.setup();
    render(<Register />);
    await llenarFormulario(user);
    await user.click(screen.getByRole("button", { name: /crear cuenta/i }));
    await screen.findByRole("heading", { name: /verifica tu correo/i });

    await user.type(screen.getByLabelText(/código de verificación/i), "123456");
    await user.click(screen.getByRole("button", { name: /confirmar cuenta/i }));

    expect(await screen.findByRole("heading", { name: /todo listo, ana/i })).toBeInTheDocument();
    expect(mocks.confirmarRegistro).toHaveBeenCalledWith({ email: "ana@syncpass.cl", codigo: "123456" });
  });

  it("reenvía otro código desde la verificación", async () => {
    mocks.useSearch.mockReturnValue("?confirmar=1");
    const user = userEvent.setup();
    render(<Register />);

    await user.type(screen.getByLabelText(/correo electrónico/i), "ana@syncpass.cl");
    await user.click(screen.getByRole("button", { name: /enviar otro código/i }));

    await waitFor(() => expect(mocks.reenviarCodigo).toHaveBeenCalledWith({ email: "ana@syncpass.cl" }));
    expect(await screen.findByText(/te enviamos un nuevo código/i)).toBeInTheDocument();
  });

  it("vuelve al formulario y abre la verificación desde el registro", async () => {
    mocks.useSearch.mockReturnValue("?confirmar=1");
    const user = userEvent.setup();
    render(<Register />);

    await user.type(screen.getByLabelText(/correo electrónico/i), "ana@syncpass.cl");
    await user.click(screen.getByRole("button", { name: /volver al registro/i }));
    expect(await screen.findByRole("heading", { name: /crea tu cuenta/i })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /confirma tu cuenta/i }));
    expect(await screen.findByRole("heading", { name: /verifica tu correo/i })).toBeInTheDocument();
  });
});
