# SyncPass Front (React)

Front web del proyecto **SyncPass**: **Vite + React 19 + TypeScript + Wouter**, autenticación con **AWS Amplify/Cognito**, estilos con **CSS Modules** y tokens, y **Tailwind v4** en componentes seleccionados. Desplegado en **Vercel** con proxy serverless a EC2.

- Rutas: `/` (Home) → `/login` → `/register` (y `/register?confirmar=1`) → `/cursos`* → `/notifications`* → cualquier otra (404). Las rutas marcadas con `*` pasan por `RequireAuth`.
- URL publicada: https://fullstack2-proyecto-kt.vercel.app
- Backend API: https://syncpass.duckdns.org (EC2, Ubuntu 26.04, Spring Boot 4.1.1)

## Requisitos

- Node.js 22+ / npm 10+

## Inicio rápido

```bash
npm install
npm run dev      # http://localhost:5173
```

En desarrollo, `vite.config.ts` redirige `/api` a `http://localhost:8080` (backend local, mismo origen). Para probar registro/confirmación se necesita ese backend; el login usa Cognito directamente con Amplify.

## Scripts

| Comando | Qué hace |
|---|---|
| `npm run dev` | Servidor de desarrollo con HMR |
| `npm run build` | Chequeo TS (`tsc -b`) + build a `dist/` |
| `npm run preview` | Previsualiza el build |
| `npm run lint` | Linter (`oxlint`) |
| `npm test` | Pruebas con Vitest (`vitest run`: API/auth + RTL) |
| `npm run test:coverage` | Vitest + cobertura V8 (`coverage/`, umbral global 80% en líneas, sentencias, funciones y ramas) |

## Estructura

```text
src/
  main.tsx              # <AuthProvider> + <App />
  App.tsx               # <Router base=BASE_URL> + Header + Switch de rutas (las protegidas, envueltas en RequireAuth)
  index.css             # tokens, reset de elementos (@layer base) y utilidades globales
  api/                  # clients HTTP tipados: client.ts (única salida al backend, agrega el Bearer), registro.ts, cursos.ts, eventos.ts, notifications.ts
  auth/                 # cognito.ts (Amplify SRP, sesión, cierre global), roles.ts (roles y tieneRol), RequireAuth.tsx (guard de rutas)
  contexts/             # AuthContext.tsx (AuthProvider + useAuth: sesión, renovación del token y 401)
  hooks/                # useDocumentTitle.ts, useGeolocalizacion.ts
  utils/                # funciones puras: curso.ts, evento.ts, telefono.ts, notificaciones.ts
  components/
    atoms/              # Icon, Logo, Botones.module.css (estilos de botón compartidos)
    molecules/          # Alerta, BotonEnvio, Dialogo, PassCard, Mapa (+ MapaLeaflet, diferido), Form.module.css
    organisms/          # Header, Footer, LoginForm, UltimosCursos, CursoForm, SesionesCurso, SesionForm
    templates/          # AuthLayout (panel de marca + formulario)
  pages/
    home/  login/  register/  cursos/  notifications/  not-found/
tests/                  # suites .test.ts/.test.tsx (Vitest + React Testing Library)
  setup.ts              # jest-dom + cleanup
coverage/               # reporte generado (text/json-summary/lcov), ignorado por git
public/                 # favicon
api/                    # serverless function proxy (Vercel) → reenvía /api/* a EC2
.github/workflows/      # deploy a Pages + tests/cobertura
docs/                   # documentación y decisiones
vercel.json             # build, output, cabeceras de seguridad y rewrites (proxy /api + SPA fallback)
```
Ejemplo completo de Atomic Design: `Icon` (átomo) → `BotonEnvio` (molécula) → `LoginForm` (organismo) → `AuthLayout` (plantilla) → `Login` (página). Capas y convenciones en [docs/ARQUITECTURA.md](./docs/ARQUITECTURA.md).

## Documentación

En [`docs/`](./docs/README.md):

1. Nuevo proyecto Vite + React + TS
2. Estructura base
3. Crear componentes (convención y clasificación)
4. Wouter (instalación, `base` y guard)
5. Deploy en GitHub Pages
6. Registro con Cognito + BD (diseño)
7. Pendientes del registro
8. Rúbrica EVA3
9. Panel de notificaciones
10. Mantenedor de cursos
11. Estado frente a la rúbrica
12. **ARQUITECTURA** (C1/C2/C3 reales)
13. **ALCANCE** (RF/RNF, casos de uso, flujos)
14. **MOCKUPS** (vistas, estados y trazabilidad)

## Sesiones con mapa y geolocalización

En `/cursos`, el botón **Sesiones** de cada curso muestra sus sesiones (`GET /api/cursos/{id}/eventos`) con fecha y hora de Santiago, recinto, dirección, cupos y el **radio de asistencia**, sobre un mapa **Leaflet + OpenStreetMap** (con su atribución). `ADMINISTRADOR` y `COORDINADOR` crean y editan sesiones (`POST`/`PUT /api/cursos/{id}/eventos`) eligiendo el punto con clic o arrastre, con el teclado, escribiendo o pegando coordenadas, o con **«Usar mi ubicación»** (`navigator.geolocation`, requiere HTTPS o localhost). La app Android valida la asistencia por GPS contra ese punto y radio. Leaflet se descarga solo al abrir un mapa (no está en el paquete de la portada). Detalle en [docs/10-mantenedor-cursos.md](./docs/10-mantenedor-cursos.md#sesiones-con-ubicación).

## Autenticación (estado real)

El login **no usa OIDC Hosted UI ni `react-oidc-context`**: `src/auth/cognito.ts` configura Amplify v6 y llama a `signIn` con **USER_SRP_AUTH** (la contraseña nunca viaja en texto plano). `obtenerSesion()` obtiene `accessToken` + `idToken`; el contexto guarda el **access token** como `token` y deriva `nombre`/`rol` de los claims del ID token (`cognito:groups`). El backend recibe `Authorization: Bearer <access token>` en las rutas `/api/*`: todas las llamadas pasan por `src/api/client.ts`, que agrega la cabecera cuando la función recibe el token.

- **Rutas protegidas:** `App.tsx` envuelve `/cursos` y `/notifications` en `RequireAuth` (`src/auth/RequireAuth.tsx`): sin sesión redirige a `/login`; `/notifications` además exige `ADMINISTRADOR` y muestra «Acceso denegado» a otros roles. Los roles viven en `src/auth/roles.ts`; la interfaz solo los usa para mostrar u ocultar opciones (el backend vuelve a validar).
- **Cerrar sesión revoca los tokens:** `cerrarSesionCognito()` llama a `signOut({ global: true })` (GlobalSignOut de Cognito). Como el backend consulta a Cognito en cada petición, un token revocado deja de servir. Si no hay conexión, la sesión local se borra igual.
- **Token vigente:** `AuthContext` renueva el access token un minuto antes de que venza. Si el backend responde 401 a un token vigente (revocado, p. ej. por un cierre de sesión en otro dispositivo), la sesión local termina y el login muestra el aviso.

Registro, confirmación y reenvío **sí pasan por el backend** (`POST /api/auth/registro`, `/auth/registro/confirmar`, `/auth/registro/reenviar-codigo`); los contratos Request están en `src/api/registro.ts`. El rol lo asigna el servidor.

## Tests y cobertura

```bash
npm test               # 177 pruebas en 28 archivos: API/auth/utils + RTL (componentes, páginas, guard y rutas, AuthContext, registro, sesiones con mapa simulado)
npm run test:coverage  # V8: 95,19% líneas / 93,58% sentencias / 90,7% funciones / 89,97% ramas (umbral 80% en las cuatro)
```

Los tests de API usan `fetch` simulado y los de componentes jsdom con mocks controlados: **no hay red ni Cognito real**. El reporte queda en `coverage/` (`lcov-report/index.html`, `coverage-summary.json`, `lcov.info`).

## Deploy

**Vercel (producción):** el proyecto de Vercel importa este repo de GitHub y publica cada push a `main` (las demás ramas generan *previews*). `vercel.json` compila con `npm run build`, sirve `dist/`, agrega cabeceras de seguridad a todas las respuestas (`X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options: DENY`, `Permissions-Policy` con geolocalización solo para el propio sitio, `Strict-Transport-Security`; sin CSP por ahora) y define un *rewrite* SPA (fallback para Wouter) + un **serverless function** (`api/proxy.ts`) que reenvía `/api/*` al backend Spring Boot en EC2. Así la SPA y la API comparten origen igual que con el proxy de Vite en desarrollo (sin CORS ni `VITE_API_BASE_URL`).

**GitHub Pages (alternativa):** cada push a `main` ejecuta el workflow `.github/workflows/deploy.yml`: instala dependencias, corre `npm run test:coverage`, publica el artifact `coverage-report`, compila con `npm run build -- --base=/fullstack2-proyecto-kt/`, agrega `404.html` como fallback SPA y despliega a GitHub Pages. Requiere **Settings > Pages > Source: GitHub Actions** una sola vez. Detalle y errores comunes en [`docs/05-github-pages.md`](./docs/05-github-pages.md).

## Nuevas funcionalidades (iteración Bastian)

- **Mapa interactivo** con `leaflet`/`react-leaflet` (`MapaLeaflet.tsx`).
- **Sesiones de cursos con ubicación** en mapa (visualización geográfica de eventos).
- **Web 100 % responsive** (adaptación móvil, tablet, desktop).
- **Historial de notificaciones persistido** (`notificacion_historial` en backend).
- **Proxy serverless** que reenvía `/api/*` a EC2 con body forwarding.

## URLs de producción

- Front: https://fullstack2-proyecto-kt.vercel.app
- Back: https://syncpass.duckdns.org (EC2, Ubuntu 26.04, Spring Boot 4.1.1)
- Proxy: Vercel serverless function reenvía `/api/*` → EC2

## Flujo de ramas (GitFlow)

`main` (producción) + `develop` + `feature/*` + `release/*` + `hotfix/*`; commits semánticos atómicos; **al final todo va a `main`** (`main == develop == origin/*`, working tree limpio). Sin secretos. Detalle: [`docs/GITFLOW.md`](docs/GITFLOW.md).
