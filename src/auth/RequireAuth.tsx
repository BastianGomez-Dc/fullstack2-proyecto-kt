import { useEffect, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { useAuth } from "../contexts/AuthContext";
import { tieneRol } from "./roles";

// Estilos con utilidades de Tailwind: ocupa el alto disponible y centra el mensaje de estado
const PAGINA = "flex-1 grid place-items-center py-16 px-4";
const ESTADO = "text-[var(--color-texto-suave)]";
const AVISO = "grid justify-items-center gap-3 max-w-[30rem] text-center";
const ENLACE =
  "inline-flex items-center min-h-11 mt-2 px-5 font-bold text-white no-underline bg-[var(--color-primario)] rounded-[var(--radio-pildora)] hover:bg-[var(--color-primario-fuerte)]";

interface RequireAuthProps {
  children: ReactNode;
  /** Roles permitidos. Si se omite, basta con tener sesión y token válidos. */
  roles?: readonly string[];
}

// Guard de ruta reutilizable (App.tsx envuelve aquí cada ruta protegida):
// 1. espera a que la sesión guardada se restaure;
// 2. sin sesión o sin token, redirige a /login (ruta absoluta: respeta el `base` del <Router>);
// 3. con sesión pero sin uno de los `roles` pedidos, muestra «Acceso denegado» (no tiene sentido volver a iniciar sesión).
const RequireAuth = ({ children, roles }: RequireAuthProps) => {
  const { isReady, isAuthenticated, token, usuario } = useAuth();
  const [, navigate] = useLocation();

  const conSesion = isAuthenticated && Boolean(token);
  const permitidoPorRol = !roles || roles.length === 0 || tieneRol(usuario, roles);
  const redirigir = isReady && !conSesion;

  useEffect(() => {
    if (redirigir) {
      navigate("/login", { replace: true });
    }
  }, [redirigir, navigate]);

  if (!isReady || redirigir) {
    return (
      <main id="contenido" className={PAGINA}>
        <p className={ESTADO} role="status">
          {isReady ? "Redirigiendo al inicio de sesión…" : "Verificando la sesión…"}
        </p>
      </main>
    );
  }

  if (!permitidoPorRol) {
    return (
      <main id="contenido" className={PAGINA}>
        <section className={AVISO} aria-labelledby="tituloAccesoDenegado">
          <h1 id="tituloAccesoDenegado" className="text-[clamp(1.5rem,1.2rem+1.2vw,2rem)]">Acceso denegado</h1>
          <p className={ESTADO}>Tu cuenta no tiene permisos para ver esta sección.</p>
          <Link className={ENLACE} href="/">Volver al inicio</Link>
        </section>
      </main>
    );
  }

  return <>{children}</>;
};

export default RequireAuth;
