import { useEffect, useId, useState } from "react";
import { Link, useLocation } from "wouter";
import { ROLES_ADMINISTRACION, tieneRol } from "../../auth/roles";
import { useAuth } from "../../contexts/AuthContext";
import Icon from "../atoms/Icon";
import Logo from "../atoms/Logo";
import styles from "./Header.module.css";

// Las secciones viven en el inicio; con BASE_URL funcionan también en GitHub Pages
const INICIO = import.meta.env.BASE_URL;
const SECCIONES = [
  { href: `${INICIO}#cursos`, texto: "Cursos" },
  { href: `${INICIO}#como-funciona`, texto: "Cómo funciona" },
  { href: `${INICIO}#preguntas`, texto: "Preguntas" },
];

const Header = () => {
  const [ubicacion] = useLocation();
  const { usuario, isAuthenticated, cerrarSesion } = useAuth();
  const [abierto, setAbierto] = useState(false);
  const idMenu = useId();

  // Escape cierra el menú móvil
  useEffect(() => {
    if (!abierto) return;
    const alPresionar = (evento: KeyboardEvent) => {
      if (evento.key === "Escape") setAbierto(false);
    };
    document.addEventListener("keydown", alPresionar);
    return () => document.removeEventListener("keydown", alPresionar);
  }, [abierto]);

  const cerrarMenu = () => setAbierto(false);
  const actual = (ruta: string) => (ubicacion === ruta ? "page" : undefined);
  const nombreVisible = usuario?.nombre?.split(" ")[0] ?? usuario?.username ?? "Mi cuenta";
  // Solo decide qué enlaces se muestran; la ruta /notifications también exige el rol (App.tsx)
  const esAdministrador = isAuthenticated && tieneRol(usuario, ROLES_ADMINISTRACION);

  return (
    <header className={styles.encabezado}>
      <div className={`container ${styles.barra}`}>
        <Link href="/" className={styles.marca} onClick={cerrarMenu} aria-label="SyncPass, ir al inicio">
          <Logo />
        </Link>

        <button
          type="button"
          className={styles.botonMenu}
          aria-expanded={abierto}
          aria-controls={idMenu}
          aria-label={abierto ? "Cerrar menú" : "Abrir menú"}
          onClick={() => setAbierto((valor) => !valor)}
        >
          <Icon nombre={abierto ? "x" : "menu"} tamano={22} />
        </button>

        <div id={idMenu} className={styles.menu} data-abierto={abierto || undefined}>
          <nav aria-label="Principal">
            <ul className={styles.enlaces}>
              <li>
                <Link href="/" className={styles.enlace} aria-current={actual("/")} onClick={cerrarMenu}>
                  Inicio
                </Link>
              </li>
              {SECCIONES.map((seccion) => (
                <li key={seccion.href}>
                  <a href={seccion.href} className={styles.enlace} onClick={cerrarMenu}>
                    {seccion.texto}
                  </a>
                </li>
              ))}
              {isAuthenticated && (
                <li>
                  <Link
                    href="/cursos"
                    className={styles.enlace}
                    aria-current={actual("/cursos")}
                    onClick={cerrarMenu}
                  >
                    {esAdministrador ? "Gestión de cursos" : "Cursos"}
                  </Link>
                </li>
              )}
              {esAdministrador && (
                <li>
                  <Link
                    href="/notifications"
                    className={styles.enlace}
                    aria-current={actual("/notifications")}
                    onClick={cerrarMenu}
                  >
                    Notificaciones
                  </Link>
                </li>
              )}
            </ul>
          </nav>

          <div className={styles.acciones}>
            {isAuthenticated ? (
              <>
                <span className={styles.usuario}>
                  <span className={styles.avatar} aria-hidden="true">
                    {nombreVisible.charAt(0).toUpperCase()}
                  </span>
                  <span className={styles.nombre}>
                    <span className="sr-only">Sesión iniciada como </span>
                    {nombreVisible}
                  </span>
                </span>
                <button
                  type="button"
                  className={styles.botonSecundario}
                  onClick={() => {
                    cerrarMenu();
                    void cerrarSesion();
                  }}
                >
                  <Icon nombre="salir" tamano={18} />
                  Cerrar sesión
                </button>
              </>
            ) : (
              <>
                <Link href="/login" className={styles.botonSecundario} aria-current={actual("/login")} onClick={cerrarMenu}>
                  Iniciar sesión
                </Link>
                <Link href="/register" className={styles.botonPrimario} aria-current={actual("/register")} onClick={cerrarMenu}>
                  Crear cuenta
                </Link>
              </>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};

export default Header;
