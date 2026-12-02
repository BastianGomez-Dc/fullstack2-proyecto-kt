import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import Logo from "../src/components/atoms/Logo";
import Alerta from "../src/components/molecules/Alerta";
import Footer from "../src/components/organisms/Footer";

// Componentes estilizados con utilidades de Tailwind (sin CSS Module): se prueba el
// comportamiento y que las variantes elijan las utilidades correctas.
describe("Componentes con Tailwind", () => {
  it("Alerta de error se anuncia de inmediato y usa los tokens de error", () => {
    render(<Alerta>No pudimos conectar</Alerta>);

    const alerta = screen.getByRole("alert");
    expect(alerta).toHaveTextContent("No pudimos conectar");
    expect(alerta).toHaveClass("animate-aparecer", "text-[var(--color-error)]");
  });

  it("Alerta de éxito usa role=status y los tokens de éxito", () => {
    render(<Alerta tipo="exito">Te enviamos otro código</Alerta>);

    const aviso = screen.getByRole("status");
    expect(aviso).toHaveTextContent("Te enviamos otro código");
    expect(aviso).toHaveClass("text-[var(--color-exito)]");
    expect(aviso).not.toHaveClass("text-[var(--color-error)]");
  });

  it("Logo cambia a texto blanco en su versión clara", () => {
    const { rerender } = render(<Logo />);
    expect(screen.getByText("SyncPass").parentElement).toHaveClass("text-[var(--color-primario-fuerte)]");

    rerender(<Logo claro />);
    expect(screen.getByText("SyncPass").parentElement).toHaveClass("text-white");
  });

  it("Footer enlaza las secciones de la portada y las páginas de cuenta", () => {
    render(<Footer />);

    const plataforma = screen.getByRole("navigation", { name: "Plataforma" });
    expect(within(plataforma).getByRole("link", { name: "Cursos" })).toHaveAttribute("href", "/#cursos");
    expect(within(plataforma).getByRole("link", { name: "Preguntas frecuentes" })).toHaveAttribute("href", "/#preguntas");

    const cuenta = screen.getByRole("navigation", { name: "Tu cuenta" });
    expect(within(cuenta).getByRole("link", { name: "Crear cuenta" })).toHaveAttribute("href", "/register");
    expect(within(cuenta).getByRole("link", { name: "Confirmar cuenta" })).toHaveAttribute("href", "/register?confirmar=1");
    expect(screen.getByText(/© \d{4} SyncPass/)).toBeInTheDocument();
  });
});
