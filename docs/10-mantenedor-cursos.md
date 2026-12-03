# Mantenedor de cursos

## Alcance

La página `/cursos` consume el CRUD existente del backend. En SyncPass, “curso” reutiliza la entidad `Proyecto`; no se crea una entidad nueva. Más tarde el backend sumó el endpoint público `GET /api/cursos/recientes` (lo usa la portada) y la validación de fechas que repite el formulario.

## Cambios realizados

- [x] Se añadieron tipos para cursos y funciones HTTP para listar, obtener detalle, crear, editar y desactivar.
- [x] Se agregó la ruta `/cursos`. Los usuarios autenticados pueden consultar cursos activos y ver el detalle.
- [x] Los usuarios `ADMINISTRADOR` pueden crear, editar y desactivar cursos desde el panel.
- [x] El formulario aplica validaciones y límites de longitud definidos por el backend.
- [x] Las fechas se muestran en español con el mes abreviado (`15 mar 2027`) en la tabla y completo (`15 de marzo de 2027`) en el detalle, y se editan con controles de fecha. La fecha de término debe ser igual o posterior a la de inicio: el calendario no ofrece días anteriores, el formulario muestra el error y no envía, y el backend repite la regla (400).
- [x] Los estados tienen badges visuales; el detalle y la confirmación de desactivación se muestran en diálogos (`molecules/Dialogo`, `<dialog>` nativo) antes de llamar a la API.
- [x] Se muestran estados de carga, errores del backend, mensajes de éxito y lista vacía.
- [x] Se agregaron pruebas de rutas, métodos HTTP, token JWT, payloads, PATCH 204 y error 403.

## Contrato utilizado

| Acción | Método y ruta | Permiso |
|---|---|---|
| Listar cursos activos | `GET /api/cursos` | Cualquier usuario autenticado |
| Últimos cursos (portada) | `GET /api/cursos/recientes?limite=3` | Público, sin token |
| Ver detalle | `GET /api/cursos/{id}` | Cualquier usuario autenticado |
| Crear | `POST /api/cursos` | `ADMINISTRADOR` |
| Editar | `PUT /api/cursos/{id}` | `ADMINISTRADOR` |
| Desactivar | `PATCH /api/cursos/{id}/desactivar` | `ADMINISTRADOR` |

El frontend envía el JWT de Cognito mediante el cliente HTTP común. La comprobación de rol controla la interfaz; el backend debe seguir validando permisos en cada endpoint de escritura.

Desactivar un curso lo marca como `FINALIZADO`; el endpoint de listado ya excluye ese estado, por lo que el curso deja de aparecer en el catálogo móvil sin borrar sus eventos, inscripciones ni asistencias.

## Sesiones con ubicación

Cada curso tiene sesiones (eventos) con fecha, cupos y **lugar**: latitud, longitud y un radio en metros. La app Android usa ese punto y radio para validar la asistencia con el GPS del teléfono (`VALIDO` / `FUERA_DE_RADIO` / `SIN_UBICACION`) y el servidor recalcula la distancia; la web es donde se define dónde ocurre cada sesión.

| Acción | Método y ruta | Permiso |
|---|---|---|
| Listar sesiones del curso (por fecha) | `GET /api/cursos/{cursoId}/eventos` | Cualquier usuario autenticado |
| Crear sesión | `POST /api/cursos/{cursoId}/eventos` (409 si el curso está finalizado) | `ADMINISTRADOR` o `COORDINADOR` |
| Editar sesión | `PUT /api/cursos/{cursoId}/eventos/{eventoId}` | `ADMINISTRADOR` o `COORDINADOR` |

- [x] Botón «Sesiones» en cada curso (y «Ver sesiones» en el detalle): `organisms/SesionesCurso`, descargado aparte. Lista nombre, fecha y hora en `America/Santiago`, recinto, dirección, cupos/quórum y radio, junto a un mapa con el punto y el círculo de cada sesión («Ver en el mapa» la destaca).
- [x] `organisms/SesionForm` con todos los campos de `EventoRequest` y los mismos límites que el backend (`utils/evento.ts`). La fecha usa `datetime-local` interpretado como hora de Santiago y se envía en milisegundos epoch UTC; al editar sin tocarla se conserva el valor exacto.
- [x] Ubicación: clic en el mapa o arrastre del marcador, «Marcar el centro del mapa» (teclado: flechas y +/-), latitud/longitud escritas (punto o coma decimal) o pegadas como par, y «Usar mi ubicación» (`hooks/useGeolocalizacion`: alta precisión, 15 s de límite, mensajes para permiso denegado, ubicación no disponible, tiempo agotado y navegador sin soporte). Centro por defecto: Santiago (-33.4489, -70.6693).
- [x] Mapa: Leaflet + `react-leaflet` con teselas de OpenStreetMap y su atribución. Los íconos del marcador se importan explícitamente (con un bundler Leaflet no los encuentra) y Leaflet con su CSS viaja en un fragmento diferido (`molecules/MapaLeaflet`), no en el paquete de la portada. El mapa se aísla en su propio contexto de apilamiento para no tapar el encabezado fijo.
- [x] Pruebas con Leaflet simulado: cliente HTTP, conversión de fechas, validación, hook de geolocalización (éxito, denegado, no disponible, tiempo agotado, sin soporte), formulario, panel y visibilidad por rol.

## Verificación

```bash
npm test       # 177 pruebas aprobadas en el corte vigente (84 antes de las sesiones; 20 en el corte original de esta guía)
npm run build  # TypeScript y build de producción correctos
npm run lint   # sin errores
```

También se comprobó en navegador que `/cursos` carga correctamente para un visitante y muestra el acceso a iniciar sesión. La integración con los endpoints requiere una sesión Cognito real y el backend disponible; las pruebas automatizadas verifican el contrato HTTP usando respuestas simuladas.
