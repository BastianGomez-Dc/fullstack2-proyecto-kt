import { useRef, useState, type SubmitEvent } from "react";
import { Link } from "wouter";
import { MENSAJE_CUENTA_NO_CONFIRMADA } from "../../auth/cognito";
import { useAuth } from "../../contexts/AuthContext";
import Icon from "../atoms/Icon";
import Alerta from "../molecules/Alerta";
import BotonEnvio from "../molecules/BotonEnvio";
import form from "../molecules/Form.module.css";

type Errores = { correo?: string; password?: string };

interface LoginFormProps {
  /** id del título, para que la plantilla (AuthLayout) nombre la sección. */
  idTitulo: string;
  /** Se llama cuando Cognito acepta las credenciales. */
  onIngreso: () => void;
}

// Organismo: formulario de inicio de sesión con su validación y el aviso de error de Cognito.
// Compone moléculas (Alerta, BotonEnvio) y átomos (Icon).
const LoginForm = ({ idTitulo, onIngreso }: LoginFormProps) => {
  const auth = useAuth();
  const [correo, setCorreo] = useState("");
  const [password, setPassword] = useState("");
  const [verPassword, setVerPassword] = useState(false);
  const [errores, setErrores] = useState<Errores>({});
  const refCorreo = useRef<HTMLInputElement | null>(null);
  const refPassword = useRef<HTMLInputElement | null>(null);

  const iniciarSesion = async (evento: SubmitEvent<HTMLFormElement>) => {
    evento.preventDefault();
    const correoLimpio = correo.trim();
    const nuevos: Errores = {};
    if (!correoLimpio) nuevos.correo = "Escribe tu correo para continuar.";
    if (!password) nuevos.password = "Escribe tu contraseña para continuar.";
    setErrores(nuevos);
    // El foco va al primer campo con error, para que el teclado y el lector de pantalla lleguen ahí
    if (nuevos.correo) return refCorreo.current?.focus();
    if (nuevos.password) return refPassword.current?.focus();

    if (await auth.iniciarSesion(correoLimpio, password)) {
      onIngreso();
    }
  };

  return (
    <>
      <div className={form.encabezado}>
        <h1 id={idTitulo} className={form.titulo}>Hola de nuevo</h1>
        <p className={form.subtitulo}>Ingresa con tu correo y contraseña.</p>
      </div>

      {auth.error && (
        <Alerta>
          <span>{auth.error}</span>
          {auth.error === MENSAJE_CUENTA_NO_CONFIRMADA && (
            <Link href="/register?confirmar=1">Confirmar mi cuenta</Link>
          )}
        </Alerta>
      )}

      <form noValidate onSubmit={iniciarSesion}>
        <div className={form.campo}>
          <label className={form.label} htmlFor="correo">Correo electrónico</label>
          <div className={form.control}>
            <span className={form.iconoCampo}><Icon nombre="correo" tamano={18} /></span>
            <input
              ref={refCorreo}
              id="correo"
              name="correo"
              className={[form.input, errores.correo ? form.inputInvalido : ""].join(" ")}
              type="email"
              inputMode="email"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="nombre@correo.cl"
              value={correo}
              onChange={(evento) => setCorreo(evento.target.value)}
              aria-invalid={Boolean(errores.correo)}
              aria-describedby={errores.correo ? "correo-error" : undefined}
              required
            />
          </div>
          {errores.correo && (
            <p id="correo-error" className={form.error}>
              <Icon nombre="alerta" tamano={14} grosor={2.5} />
              {errores.correo}
            </p>
          )}
        </div>

        <div className={form.campo}>
          <label className={form.label} htmlFor="password">Contraseña</label>
          <div className={form.control}>
            <span className={form.iconoCampo}><Icon nombre="candado" tamano={18} /></span>
            <input
              ref={refPassword}
              id="password"
              name="password"
              className={[form.input, form.inputConBoton, errores.password ? form.inputInvalido : ""].join(" ")}
              type={verPassword ? "text" : "password"}
              autoComplete="current-password"
              value={password}
              onChange={(evento) => setPassword(evento.target.value)}
              aria-invalid={Boolean(errores.password)}
              aria-describedby={errores.password ? "password-error" : undefined}
              required
            />
            <button
              type="button"
              className={form.botonVer}
              onClick={() => setVerPassword((visible) => !visible)}
              aria-label={verPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
              aria-pressed={verPassword}
            >
              <Icon nombre={verPassword ? "ojoTachado" : "ojo"} />
            </button>
          </div>
          {errores.password && (
            <p id="password-error" className={form.error}>
              <Icon nombre="alerta" tamano={14} grosor={2.5} />
              {errores.password}
            </p>
          )}
        </div>

        <BotonEnvio texto="Iniciar sesión" textoCargando="Verificando…" cargando={auth.isLoading} />
      </form>

      <div className={form.enlacesSecundarios}>
        <p className={form.pieFormulario}>
          ¿Primera vez en SyncPass?
          <Link className={form.botonEnlace} href="/register">Crea tu cuenta</Link>
        </p>
        <p className={form.pieFormulario}>
          ¿No confirmaste tu correo?
          <Link className={form.botonEnlace} href="/register?confirmar=1">Confirmar cuenta</Link>
        </p>
      </div>
    </>
  );
};

export default LoginForm;
