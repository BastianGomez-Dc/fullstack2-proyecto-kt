// @vitest-environment node
import { describe, expect, it } from "vitest";
import type { Evento } from "../src/api/eventos";
import {
  aEventoRequest,
  epochAFechaLocal,
  fechaLocalAEpoch,
  formatearFechaSesion,
  formatearHoraSesion,
  formatearMetros,
  leerDecimal,
  leerParCoordenadas,
  ordenarEventos,
  puntoDesdeValores,
  radioDesdeValor,
  validarEvento,
  valoresDesdeEvento,
  type ValoresEvento,
} from "../src/utils/evento";

const VALIDOS: ValoresEvento = {
  nombre: "Sesión 1",
  fechaHora: "2027-03-15T18:30",
  cuposMaximos: "30",
  quorumMinimo: "10",
  recinto: "Sede vecinal UV 12",
  direccion: "Av. Matta 1234, Santiago",
  latitud: "-33.448900",
  longitud: "-70.669300",
  radioMetros: "150",
};

const EVENTO: Evento = {
  id: 31,
  proyectoId: 7,
  nombre: "Sesión 1",
  // 15 de marzo de 2027, 18:30:45 en Santiago (verano, UTC-3)
  fechaHora: Date.UTC(2027, 2, 15, 21, 30, 45),
  cuposMaximos: 30,
  quorumMinimo: 10,
  recinto: "Sede vecinal UV 12",
  direccion: "Av. Matta 1234, Santiago",
  latitud: -33.4489,
  longitud: -70.6693,
  radioMetros: 150,
};

describe("utils/evento: fecha y hora en America/Santiago", () => {
  it("convierte la hora local de Santiago a epoch UTC en horario de verano (UTC-3) y de invierno (UTC-4)", () => {
    expect(fechaLocalAEpoch("2027-03-15T18:30")).toBe(Date.UTC(2027, 2, 15, 21, 30));
    expect(fechaLocalAEpoch("2027-07-15T18:30")).toBe(Date.UTC(2027, 6, 15, 22, 30));
    expect(fechaLocalAEpoch("2027-07-15T18:30:15")).toBe(Date.UTC(2027, 6, 15, 22, 30, 15));
  });

  it("hace el camino inverso para el control datetime-local", () => {
    expect(epochAFechaLocal(Date.UTC(2027, 2, 15, 21, 30))).toBe("2027-03-15T18:30");
    expect(epochAFechaLocal(Date.UTC(2027, 6, 16, 2, 5))).toBe("2027-07-15T22:05");
    // Ida y vuelta a lo largo del año, incluidos los días de cambio de hora
    for (const valor of ["2027-01-01T00:00", "2027-04-03T23:30", "2027-09-04T23:59", "2027-12-31T23:59"]) {
      expect(epochAFechaLocal(fechaLocalAEpoch(valor) ?? 0)).toBe(valor);
    }
  });

  it("rechaza fechas incompletas o imposibles", () => {
    expect(fechaLocalAEpoch("")).toBeNull();
    expect(fechaLocalAEpoch("2027-03-15")).toBeNull();
    expect(fechaLocalAEpoch("2027-02-30T10:00")).toBeNull();
    expect(fechaLocalAEpoch("2027-03-15T24:00")).toBeNull();
  });

  it("formatea fecha y hora en español de Chile y en hora de Santiago", () => {
    expect(formatearFechaSesion(Date.UTC(2027, 2, 15, 21, 30))).toBe("lunes, 15 de marzo de 2027");
    expect(formatearHoraSesion(Date.UTC(2027, 2, 15, 21, 30))).toBe("18:30");
    // A las 02:30 UTC del 16 todavía es 15 en Santiago
    expect(formatearFechaSesion(Date.UTC(2027, 2, 16, 2, 30))).toBe("lunes, 15 de marzo de 2027");
    expect(formatearMetros(1500)).toBe("1.500 m");
  });
});

describe("utils/evento: coordenadas", () => {
  it("lee decimales con punto o coma y descarta texto", () => {
    expect(leerDecimal(" -33.4489 ")).toBe(-33.4489);
    expect(leerDecimal("-33,4489")).toBe(-33.4489);
    expect(leerDecimal("abc")).toBeNull();
    expect(leerDecimal("")).toBeNull();
    expect(leerDecimal("1e3")).toBeNull();
  });

  it("reconoce un par «latitud, longitud» pegado", () => {
    expect(leerParCoordenadas("-33.4489, -70.6693")).toEqual({ latitud: -33.4489, longitud: -70.6693 });
    expect(leerParCoordenadas("-33.4489;-70.6693")).toEqual({ latitud: -33.4489, longitud: -70.6693 });
    // Un espacio no separa: escribir «-33.4 7» por error no debe convertirse en un par
    expect(leerParCoordenadas("-33.4489 -70.6693")).toBeNull();
    // Una sola coordenada con coma decimal no es un par
    expect(leerParCoordenadas("-33,4489")).toBeNull();
    expect(leerParCoordenadas("-33.4489")).toBeNull();
    expect(leerParCoordenadas("95.1, 10.2")).toBeNull();
  });

  it("solo entrega un punto o un radio dibujables si están en rango", () => {
    expect(puntoDesdeValores({ latitud: "-33.4489", longitud: "-70.6693" })).toEqual({
      latitud: -33.4489,
      longitud: -70.6693,
    });
    expect(puntoDesdeValores({ latitud: "-91", longitud: "-70" })).toBeNull();
    expect(puntoDesdeValores({ latitud: "", longitud: "-70" })).toBeNull();
    expect(radioDesdeValor("150")).toBe(150);
    expect(radioDesdeValor("5")).toBeNull();
    expect(radioDesdeValor("5001")).toBeNull();
    expect(radioDesdeValor("10.5")).toBeNull();
  });
});

describe("utils/evento: validación (mismos límites que EventoRequest)", () => {
  it("acepta valores válidos", () => {
    expect(validarEvento(VALIDOS)).toEqual({});
  });

  it("exige todos los campos de una sesión nueva", () => {
    const errores = validarEvento({ ...valoresDesdeEvento(null), quorumMinimo: "", radioMetros: "" });
    expect(Object.keys(errores).sort()).toEqual(
      [
        "cuposMaximos",
        "direccion",
        "fechaHora",
        "latitud",
        "longitud",
        "nombre",
        "quorumMinimo",
        "radioMetros",
        "recinto",
      ].sort(),
    );
    expect(errores.latitud).toBe("Marca el punto en el mapa o escribe la latitud.");
  });

  it("aplica los límites de largo, cupos, quórum, coordenadas y radio", () => {
    const errores = validarEvento({
      ...VALIDOS,
      nombre: "a".repeat(151),
      recinto: "b".repeat(151),
      direccion: "c".repeat(201),
      cuposMaximos: "10001",
      latitud: "-90.5",
      longitud: "181",
      radioMetros: "9",
    });
    expect(errores.nombre).toBe("Acorta el nombre a 150 caracteres o menos.");
    expect(errores.recinto).toBe("Acorta el recinto a 150 caracteres o menos.");
    expect(errores.direccion).toBe("Acorta la dirección a 200 caracteres o menos.");
    expect(errores.cuposMaximos).toBe("Los cupos máximos deben ser un número entero entre 1 y 10.000.");
    expect(errores.latitud).toBe("La latitud debe ser un número entre -90 y 90.");
    expect(errores.longitud).toBe("La longitud debe ser un número entre -180 y 180.");
    expect(errores.radioMetros).toBe("El radio debe ser un número entero entre 10 y 5.000 metros.");

    expect(validarEvento({ ...VALIDOS, cuposMaximos: "0" }).cuposMaximos).toMatch(/entre 1 y 10\.000/);
    expect(validarEvento({ ...VALIDOS, cuposMaximos: "2.5" }).cuposMaximos).toMatch(/número entero/);
    expect(validarEvento({ ...VALIDOS, radioMetros: "5000" }).radioMetros).toBeUndefined();
    expect(validarEvento({ ...VALIDOS, latitud: "90", longitud: "-180" })).toEqual({});
  });

  it("el quórum no puede superar los cupos ni ser negativo", () => {
    expect(validarEvento({ ...VALIDOS, quorumMinimo: "31" }).quorumMinimo).toBe(
      "El quórum mínimo no puede superar los cupos máximos (30).",
    );
    expect(validarEvento({ ...VALIDOS, quorumMinimo: "30" }).quorumMinimo).toBeUndefined();
    expect(validarEvento({ ...VALIDOS, quorumMinimo: "0" }).quorumMinimo).toBeUndefined();
    expect(validarEvento({ ...VALIDOS, quorumMinimo: "-1" }).quorumMinimo).toBe(
      "El quórum mínimo debe ser un número entero, 0 o mayor.",
    );
    // Con cupos inválidos se valida contra el máximo absoluto
    expect(validarEvento({ ...VALIDOS, cuposMaximos: "", quorumMinimo: "10001" }).quorumMinimo).toBe(
      "El quórum mínimo no puede superar 10.000.",
    );
  });
});

describe("utils/evento: conversión al contrato", () => {
  it("normaliza textos y convierte fecha y números", () => {
    expect(aEventoRequest({ ...VALIDOS, nombre: "  Sesión 1  ", latitud: "-33,4489" })).toEqual({
      nombre: "Sesión 1",
      fechaHora: Date.UTC(2027, 2, 15, 21, 30),
      cuposMaximos: 30,
      quorumMinimo: 10,
      recinto: "Sede vecinal UV 12",
      direccion: "Av. Matta 1234, Santiago",
      latitud: -33.4489,
      longitud: -70.6693,
      radioMetros: 150,
    });
  });

  it("al editar sin tocar la fecha conserva el instante exacto (con segundos)", () => {
    const valores = valoresDesdeEvento(EVENTO);
    expect(valores.fechaHora).toBe("2027-03-15T18:30");
    expect(valores.latitud).toBe("-33.448900");
    expect(aEventoRequest(valores, EVENTO).fechaHora).toBe(EVENTO.fechaHora);
    expect(aEventoRequest({ ...valores, fechaHora: "2027-03-16T09:00" }, EVENTO).fechaHora).toBe(
      Date.UTC(2027, 2, 16, 12, 0),
    );
  });

  it("ordena por fecha y luego por id, como el backend", () => {
    const a = { ...EVENTO, id: 2, fechaHora: 2000 };
    const b = { ...EVENTO, id: 1, fechaHora: 2000 };
    const c = { ...EVENTO, id: 3, fechaHora: 1000 };
    expect(ordenarEventos([a, b, c]).map((evento) => evento.id)).toEqual([3, 1, 2]);
  });
});
