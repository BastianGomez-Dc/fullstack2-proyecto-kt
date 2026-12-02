import { Link, useLocation } from "wouter";
import useDocumentTitle from "../../hooks/useDocumentTitle";
import { useAuth } from "../../contexts/AuthContext";
import AuthLayout from "../../components/templates/AuthLayout";
import LoginForm from "../../components/organisms/LoginForm";
import Icon from "../../components/atoms/Icon";
import form from "../../components/molecules/Form.module.css";

// Página /login: la plantilla AuthLayout con el organismo LoginForm (o el aviso de sesión activa)
const Login = () => {
  const auth = useAuth();
  const [, navigate] = useLocation();

  useDocumentTitle("Iniciar sesión");

  const nombre = auth.usuario?.nombre ?? auth.usuario?.username;

  return (
    <AuthLayout
      idTitulo="tituloLogin"
      panelTitulo="Tu curso, verificado en un solo lugar."
      panelTexto="Inicia sesión para revisar tus cursos, tus inscripciones y tu código de acceso."
    >
      {auth.isAuthenticated ? (
        <div className={form.exito} role="status">
          <span className={form.exitoIcono}>
            <Icon nombre="check" tamano={28} grosor={2.5} />
          </span>
          <h1 id="tituloLogin" className={form.titulo}>Ya iniciaste sesión</h1>
          <p className={form.subtitulo}>
            {nombre ? <>Estás conectado como <strong>{nombre}</strong>.</> : "Tu sesión está activa."}
          </p>
          <div className={form.acciones}>
            <Link className={form.botonPrimario} href="/">
              Ir al inicio
              <Icon nombre="flechaDerecha" tamano={18} className={form.flecha} />
            </Link>
            <button type="button" className={form.botonSecundario} onClick={() => void auth.cerrarSesion()}>
              <Icon nombre="salir" tamano={18} />
              Cerrar sesión
            </button>
          </div>
        </div>
      ) : (
        <LoginForm idTitulo="tituloLogin" onIngreso={() => navigate("/")} />
      )}
    </AuthLayout>
  );
};

export default Login;
