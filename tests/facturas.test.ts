import { describe, expect, it } from "vitest";
import { calcularTotales, filtrarPeriodo, formatoNumero, hoyEnEspana, libroCsv, problemasParaEmitir, resumir, trimestreDe } from "@/lib/facturas/calculo";
import { datosConocidos } from "@/lib/facturas/servicio";
import type { Factura } from "@/lib/facturas/tipos";

function factura(p: Partial<Factura>): Factura {
  return {
    id: "x", creadaEn: "2026-01-01T00:00:00Z", estado: "emitida", serie: "F", numero: "F2026-0001", fecha: "2026-02-10",
    fechaOperacion: null, destinatario: { nombre: "Cliente SL", nif: "B20000000", direccion: "Donostia", email: "a@b.es" },
    lineas: [{ concepto: "Transporte", cantidad: 1, precio: 100 }], tipoIva: 21, tipoRetencion: 0,
    base: 100, cuotaIva: 21, retencion: 0, total: 121, notas: "", pedidoId: null, rectificaA: null,
    motivoRectificacion: null, cobradaEn: null, ...p,
  };
}

describe("facturas", () => {
  it("calcula base, IVA, retención y total redondeando a céntimos", () => {
    expect(calcularTotales([{ concepto: "a", cantidad: 3, precio: 33.335 }, { concepto: "b", cantidad: 1, precio: 0.1 }], 21, 1)).toEqual({
      base: 100.11, cuotaIva: 21.02, retencion: 1, total: 120.13,
    });
  });

  it("numera con serie, año y 4 cifras", () => {
    expect(formatoNumero("F", 2026, 7)).toBe("F2026-0007");
  });

  it("saca el trimestre de una fecha", () => {
    expect(trimestreDe("2026-03-31")).toEqual({ anio: 2026, trimestre: 1 });
    expect(trimestreDe("2026-04-01")).toEqual({ anio: 2026, trimestre: 2 });
    expect(trimestreDe("2026-12-31")).toEqual({ anio: 2026, trimestre: 4 });
  });

  it("usa la fecha de España, no la UTC", () => {
    expect(hoyEnEspana(new Date("2026-12-31T23:30:00Z"))).toBe("2027-01-01");
  });

  it("resume solo las emitidas del periodo, restando rectificativas", () => {
    const fs = [
      factura({}),
      factura({ id: "r", serie: "R", numero: "R2026-0001", base: -100, cuotaIva: -21, total: -121, rectificaA: "F2026-0001" }),
      factura({ id: "b", estado: "borrador", numero: null, fecha: null }),
      factura({ id: "q2", fecha: "2026-05-01", numero: "F2026-0002" }),
    ];
    const t1 = filtrarPeriodo(fs, 2026, 1);
    expect(t1.map((f) => f.id)).toEqual(["x", "r"]);
    expect(resumir(t1)).toMatchObject({ facturas: 2, base: 0, cuotaIva: 0, total: 0, sinCobrar: 1 });
    expect(filtrarPeriodo(fs, 2026, null)).toHaveLength(3);
  });

  it("exporta el libro en CSV con ; y coma decimal", () => {
    const csv = libroCsv([factura({ destinatario: { nombre: "Uno; Dos", nif: "B1", direccion: "", email: "" } })]);
    expect(csv.startsWith("\uFEFFFecha expedición;")).toBe(true);
    expect(csv).toContain('2026-02-10;;F2026-0001;Completa;;B1;"Uno; Dos";100,00;21,00;21,00;0,00;121,00;');
  });

  it("no deja emitir sin datos del cliente o sin motivo de rectificación", () => {
    expect(problemasParaEmitir(factura({}))).toEqual([]);
    expect(problemasParaEmitir(factura({ destinatario: { nombre: "", nif: "", direccion: "", email: "" } }))).toHaveLength(3);
    expect(problemasParaEmitir(factura({ serie: "R", rectificaA: "F2026-0001", total: -121 }))).toEqual(["falta el motivo de la rectificación"]);
  });

  it("recuerda NIF y dirección de un cliente ya facturado", () => {
    expect(datosConocidos([factura({})], "  cliente sl ", "")?.nif).toBe("B20000000");
    expect(datosConocidos([factura({})], "Otro", "a@b.es")?.nif).toBe("B20000000");
    expect(datosConocidos([factura({})], "Otro", "")).toBeNull();
  });
});
