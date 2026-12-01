import type { Evento, EventoRequest } from "../api/eventos.ts";

// Lógica pura de las sesiones (sin React ni HTTP), para poder probarla en entorno node.

/** Las sesiones se muestran y se editan en hora de Chile continental, sin importar la zona del navegador. */
export const ZONA_HORARIA = "America/Santiago";

/** Centro por defecto del mapa cuando aún no hay un punto: Plaza de Armas de Santiago. */
export const CENTRO_SANTIAGO = { latitud: -33.4489, longitud: -70.6693 } as const;

/** Límites del `EventoRequest` del backend. */
export const LIMITES_EVENTO = {
  nombre: 150,
  recinto: 150,
  direccion: 200,
  cuposMin: 1,
  cuposMax: 10_000,
  radioMin: 10,
  radioMax: 5_000,
} as const;

export const RADIO_POR_DEFECTO = 100;

/** Valores tal como están en los campos del formulario (texto), antes de convertirlos. */
export interface ValoresEvento {
  nombre: string;
  /** `yyyy-MM-ddTHH:mm` de un `<input type="datetime-local">`, en hora de Santiago. */
  fechaHora: string;
  cuposMaximos: string;
  quorumMinimo: string;
  recinto: string;
  direccion: string;
  latitud: string;
  longitud: string;
  radioMetros: string;
}

export type CampoEvento = keyof ValoresEvento;
export type ErroresEvento = Partial<Record<CampoEvento, string>>;

/** Orden visual de los campos: el resumen de errores y el foco lo siguen. */
export const ORDEN_CAMPOS_EVENTO: readonly CampoEvento[] = [
  "nombre",
  "fechaHora",
  "cuposMaximos",
  "quorumMinimo",
  "recinto",
  "direccion",
  "latitud",
  "longitud",
  "radioMetros",
];

export const ETIQUETAS_CAMPO_EVENTO: Record<CampoEvento, string> = {
  nombre: "Nombre",
  fechaHora: "Fecha y hora",
  cuposMaximos: "Cupos máximos",
  quorumMinimo: "Quórum mínimo",
  recinto: "Recinto",
  direccion: "Dirección",
  latitud: "Latitud",
  longitud: "Longitud",
  radioMetros: "Radio",
};

// ---------- Fechas: epoch ms UTC <-> hora de Santiago ----------

// Se crean una sola vez: construir Intl.DateTimeFormat en cada render es costoso
const PARTES_SANTIAGO = new Intl.DateTimeFormat("en-US", {
  timeZone: ZONA_HORARIA,
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});
const FORMATO_FECHA = new Intl.DateTimeFormat("es-CL", {
  timeZone: ZONA_HORARIA,
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});
const FORMATO_HORA = new Intl.DateTimeFormat("es-CL", {
  timeZone: ZONA_HORARIA,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
const FORMATO_ENTERO = new Intl.NumberFormat("es-CL");

interface PartesFecha {
  anio: number;
  mes: number;
  dia: number;
  hora: number;
  minuto: number;
  segundo: number;
}

function partesEnSantiago(ms: number): PartesFecha {
  const partes: Record<string, number> = {};
  for (const { type, value } of PARTES_SANTIAGO.formatToParts(ms)) {
    if (type !== "literal") partes[type] = Number(value);
  }
  return {
    anio: partes.year,
    mes: partes.month,
    dia: partes.day,
    hora: partes.hour,
    minuto: partes.minute,
    segundo: partes.second,
  };
}

/** Diferencia (ms) entre la hora de Santiago y UTC en ese instante: -3 h en verano, -4 h en invierno. */
function desfaseSantiago(ms: number): number {
  const p = partesEnSantiago(ms);
  return Date.UTC(p.anio, p.mes - 1, p.dia, p.hora, p.minuto, p.segundo) - (ms - (((ms % 1000) + 1000) % 1000));
}

const dosDigitos = (numero: number) => String(numero).padStart(2, "0");

/** Epoch ms → `yyyy-MM-ddTHH:mm` en hora de Santiago, para un `<input type="datetime-local">`. */
export function epochAFechaLocal(ms: number): string {
  const p = partesEnSantiago(ms);
  return `${String(p.anio).padStart(4, "0")}-${dosDigitos(p.mes)}-${dosDigitos(p.dia)}T${dosDigitos(p.hora)}:${dosDigitos(p.minuto)}`;
}

const FECHA_LOCAL = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/;

/**
 * `yyyy-MM-ddTHH:mm` interpretado como hora de Santiago → epoch ms UTC; null si no es una fecha válida.
 * En el cambio de hora de septiembre no existe la medianoche (00:00–00:59): esa hora se corre a la siguiente.
 */
export function fechaLocalAEpoch(valor: string): number | null {
  const partes = FECHA_LOCAL.exec(valor);
  if (!partes) return null;
  const [anio, mes, dia, hora, minuto, segundo = 0] = partes.slice(1).map((parte) => Number(parte ?? 0));
  if (hora > 23 || minuto > 59 || segundo > 59) return null;
  const comoUtc = Date.UTC(anio, mes - 1, dia, hora, minuto, segundo);
  const control = new Date(comoUtc);
  // Descarta fechas imposibles como 2027-02-30
  if (control.getUTCMonth() !== mes - 1 || control.getUTCDate() !== dia) return null;

  // El desfase depende del instante; se recalcula una vez por si el primer cálculo cruzó un cambio de hora
  const primerDesfase = desfaseSantiago(comoUtc);
  let ms = comoUtc - primerDesfase;
  const segundoDesfase = desfaseSantiago(ms);
  if (segundoDesfase !== primerDesfase) ms = comoUtc - segundoDesfase;
  return ms;
}

/** "lunes, 15 de marzo de 2027" en hora de Santiago. */
export function formatearFechaSesion(ms: number): string {
  return FORMATO_FECHA.format(ms);
}

/** "18:30" en hora de Santiago. */
export function formatearHoraSesion(ms: number): string {
  return FORMATO_HORA.format(ms);
}

// ---------- Números y coordenadas ----------

/** "1.500 m" */
export function formatearMetros(metros: number): string {
  return `${FORMATO_ENTERO.format(metros)} m`;
}

/** Coordenada con 6 decimales (≈ 11 cm): suficiente para un recinto y estable al ida y vuelta. */
export function formatearCoordenada(valor: number): string {
  return valor.toFixed(6);
}

const DECIMAL = /^[-+]?\d+(?:[.,]\d+)?$/;
const ENTERO = /^\d+$/;

/** Acepta punto o coma decimal ("-33,4489"); null si no es un número. */
export function leerDecimal(valor: string): number | null {
  const limpio = valor.trim();
  return DECIMAL.test(limpio) ? Number(limpio.replace(",", ".")) : null;
}

function leerEntero(valor: string): number | null {
  const limpio = valor.trim();
  return ENTERO.test(limpio) ? Number(limpio) : null;
}

/**
 * Un par "lat, lng" como el que copia Google Maps u OpenStreetMap ("-33.4489, -70.6693"). Solo coma o
 * punto y coma separan: un espacio tecleado por error ("-33.4 7") no debe convertirse en un par.
 */
const PAR_COORDENADAS = /^\s*([-+]?\d{1,2}(?:\.\d+)?)\s*[,;]\s*([-+]?\d{1,3}(?:\.\d+)?)\s*$/;

export function leerParCoordenadas(texto: string): { latitud: number; longitud: number } | null {
  // Exige un punto decimal en alguna parte: "-33,4489" es una latitud con coma decimal, no un par
  if (!texto.includes(".")) return null;
  const partes = PAR_COORDENADAS.exec(texto);
  if (!partes) return null;
  const latitud = Number(partes[1]);
  const longitud = Number(partes[2]);
  return Math.abs(latitud) <= 90 && Math.abs(longitud) <= 180 ? { latitud, longitud } : null;
}

/** Punto válido para dibujar en el mapa, o null si alguna coordenada falta o está fuera de rango. */
export function puntoDesdeValores(valores: Pick<ValoresEvento, "latitud" | "longitud">) {
  const latitud = leerDecimal(valores.latitud);
  const longitud = leerDecimal(valores.longitud);
  if (latitud === null || longitud === null) return null;
  if (Math.abs(latitud) > 90 || Math.abs(longitud) > 180) return null;
  return { latitud, longitud };
}

/** Radio válido para dibujar el círculo, o null si está fuera de los límites del backend. */
export function radioDesdeValor(valor: string): number | null {
  const radio = leerEntero(valor);
  return radio !== null && radio >= LIMITES_EVENTO.radioMin && radio <= LIMITES_EVENTO.radioMax ? radio : null;
}

// ---------- Formulario ----------

export function valoresDesdeEvento(evento: Evento | null): ValoresEvento {
  if (!evento) {
    return {
      nombre: "",
      fechaHora: "",
      cuposMaximos: "",
      quorumMinimo: "0",
      recinto: "",
      direccion: "",
      latitud: "",
      longitud: "",
      radioMetros: String(RADIO_POR_DEFECTO),
    };
  }
  return {
    nombre: evento.nombre,
    fechaHora: epochAFechaLocal(evento.fechaHora),
    cuposMaximos: String(evento.cuposMaximos),
    quorumMinimo: String(evento.quorumMinimo),
    recinto: evento.recinto,
    direccion: evento.direccion,
    latitud: formatearCoordenada(evento.latitud),
    longitud: formatearCoordenada(evento.longitud),
    radioMetros: String(evento.radioMetros),
  };
}

const CUPOS_MAX_TEXTO = FORMATO_ENTERO.format(LIMITES_EVENTO.cuposMax);
const RADIO_MAX_TEXTO = FORMATO_ENTERO.format(LIMITES_EVENTO.radioMax);

function validarTexto(valor: string, limite: number, vacio: string, largo: string): string | undefined {
  const limpio = valor.trim();
  if (!limpio) return vacio;
  if (limpio.length > limite) return largo;
  return undefined;
}

/** Mensajes con causa y cómo corregirla. Las mismas reglas que valida el backend (`EventoRequest`). */
export function validarEvento(valores: ValoresEvento): ErroresEvento {
  const errores: ErroresEvento = {};
  const asignar = (campo: CampoEvento, error: string | undefined) => {
    if (error) errores[campo] = error;
  };

  asignar(
    "nombre",
    validarTexto(
      valores.nombre,
      LIMITES_EVENTO.nombre,
      "Escribe el nombre de la sesión.",
      `Acorta el nombre a ${LIMITES_EVENTO.nombre} caracteres o menos.`,
    ),
  );

  const fechaHora = fechaLocalAEpoch(valores.fechaHora);
  if (fechaHora === null || fechaHora <= 0) errores.fechaHora = "Elige la fecha y la hora de la sesión.";

  const cupos = leerEntero(valores.cuposMaximos);
  if (!valores.cuposMaximos.trim()) {
    errores.cuposMaximos = `Indica los cupos máximos (entre 1 y ${CUPOS_MAX_TEXTO}).`;
  } else if (cupos === null || cupos < LIMITES_EVENTO.cuposMin || cupos > LIMITES_EVENTO.cuposMax) {
    errores.cuposMaximos = `Los cupos máximos deben ser un número entero entre 1 y ${CUPOS_MAX_TEXTO}.`;
  }

  const quorum = leerEntero(valores.quorumMinimo);
  if (!valores.quorumMinimo.trim()) {
    errores.quorumMinimo = "Indica el quórum mínimo (0 si no se exige).";
  } else if (quorum === null) {
    errores.quorumMinimo = "El quórum mínimo debe ser un número entero, 0 o mayor.";
  } else if (cupos !== null && !errores.cuposMaximos && quorum > cupos) {
    errores.quorumMinimo = `El quórum mínimo no puede superar los cupos máximos (${FORMATO_ENTERO.format(cupos)}).`;
  } else if (quorum > LIMITES_EVENTO.cuposMax) {
    errores.quorumMinimo = `El quórum mínimo no puede superar ${CUPOS_MAX_TEXTO}.`;
  }

  asignar(
    "recinto",
    validarTexto(
      valores.recinto,
      LIMITES_EVENTO.recinto,
      "Indica el recinto, por ejemplo «Sede vecinal UV 12».",
      `Acorta el recinto a ${LIMITES_EVENTO.recinto} caracteres o menos.`,
    ),
  );
  asignar(
    "direccion",
    validarTexto(
      valores.direccion,
      LIMITES_EVENTO.direccion,
      "Escribe la dirección del recinto.",
      `Acorta la dirección a ${LIMITES_EVENTO.direccion} caracteres o menos.`,
    ),
  );

  const latitud = leerDecimal(valores.latitud);
  if (!valores.latitud.trim()) errores.latitud = "Marca el punto en el mapa o escribe la latitud.";
  else if (latitud === null || Math.abs(latitud) > 90) errores.latitud = "La latitud debe ser un número entre -90 y 90.";

  const longitud = leerDecimal(valores.longitud);
  if (!valores.longitud.trim()) errores.longitud = "Marca el punto en el mapa o escribe la longitud.";
  else if (longitud === null || Math.abs(longitud) > 180) {
    errores.longitud = "La longitud debe ser un número entre -180 y 180.";
  }

  if (!valores.radioMetros.trim()) {
    errores.radioMetros = `Indica el radio en metros (entre 10 y ${RADIO_MAX_TEXTO}).`;
  } else if (radioDesdeValor(valores.radioMetros) === null) {
    errores.radioMetros = `El radio debe ser un número entero entre 10 y ${RADIO_MAX_TEXTO} metros.`;
  }

  return errores;
}

/**
 * Convierte valores ya validados al contrato del backend. Si la fecha no se tocó al editar, se
 * conserva el `fechaHora` original exacto (el campo solo muestra minutos y perdería los segundos).
 */
export function aEventoRequest(valores: ValoresEvento, original: Evento | null = null): EventoRequest {
  const fechaSinCambios = original !== null && valores.fechaHora === epochAFechaLocal(original.fechaHora);
  return {
    nombre: valores.nombre.trim(),
    fechaHora: fechaSinCambios ? original.fechaHora : (fechaLocalAEpoch(valores.fechaHora) ?? 0),
    cuposMaximos: Number(valores.cuposMaximos.trim()),
    quorumMinimo: Number(valores.quorumMinimo.trim()),
    recinto: valores.recinto.trim(),
    direccion: valores.direccion.trim(),
    latitud: leerDecimal(valores.latitud) ?? 0,
    longitud: leerDecimal(valores.longitud) ?? 0,
    radioMetros: Number(valores.radioMetros.trim()),
  };
}

/** Mismo orden que devuelve el backend: por fecha y luego por id. */
export function ordenarEventos(eventos: Evento[]): Evento[] {
  return [...eventos].sort((a, b) => a.fechaHora - b.fechaHora || a.id - b.id);
}
