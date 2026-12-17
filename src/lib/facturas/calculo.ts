import type { Factura, LineaFactura } from "./tipos";

/** Redondeo a céntimos (evita el 0.1 + 0.2 de JavaScript). */
export function r2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function importeLinea(l: LineaFactura): number {
  return r2(l.cantidad * l.precio);
}

export function calcularTotales(lineas: LineaFactura[], tipoIva: number, tipoRetencion: number) {
  const base = r2(lineas.reduce((s, l) => s + importeLinea(l), 0));
  const cuotaIva = r2((base * tipoIva) / 100);
  const retencion = r2((base * tipoRetencion) / 100);
  return { base, cuotaIva, retencion, total: r2(base + cuotaIva - retencion) };
}

export function formatoNumero(serie: string, anio: number, n: number): string {
  return `${serie}${anio}-${String(n).padStart(4, "0")}`;
}

export function trimestreDe(fecha: string): { anio: number; trimestre: 1 | 2 | 3 | 4 } {
  const [a, m] = fecha.split("-").map(Number);
  return { anio: a, trimestre: (Math.floor((m - 1) / 3) + 1) as 1 | 2 | 3 | 4 };
}

/** Fecha de hoy en España (AAAA-MM-DD). */
export function hoyEnEspana(ahora = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid", year: "numeric", month: "2-digit", day: "2-digit" }).format(ahora);
}

export function euros(n: number): string {
  return n.toLocaleString("es-ES", { style: "currency", currency: "EUR" });
}

export type Resumen = {
  facturas: number;
  base: number;
  cuotaIva: number;
  retencion: number;
  total: number;
  sinCobrar: number;
};

export function resumir(facturas: Factura[]): Resumen {
  const em = facturas.filter((f) => f.estado === "emitida");
  return {
    facturas: em.length,
    base: r2(em.reduce((s, f) => s + f.base, 0)),
    cuotaIva: r2(em.reduce((s, f) => s + f.cuotaIva, 0)),
    retencion: r2(em.reduce((s, f) => s + f.retencion, 0)),
    total: r2(em.reduce((s, f) => s + f.total, 0)),
    sinCobrar: em.filter((f) => !f.cobradaEn && f.total > 0).length,
  };
}

export function filtrarPeriodo(facturas: Factura[], anio: number, trimestre: number | null): Factura[] {
  return facturas.filter((f) => {
    if (f.estado !== "emitida" || !f.fecha) return false;
    const t = trimestreDe(f.fecha);
    return t.anio === anio && (trimestre == null || t.trimestre === trimestre);
  });
}

const dec = (n: number) => n.toFixed(2).replace(".", ",");
const celda = (s: string) => (/[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);

/**
 * Libro registro de facturas expedidas en CSV (separado por ; y con coma decimal,
 * para que Excel en español lo abra bien). Es lo que pide la gestoría para el 303
 * y el libro de IVA.
 */
export function libroCsv(facturas: Factura[]): string {
  const cab = [
    "Fecha expedición", "Fecha operación", "Número", "Tipo", "Rectifica a",
    "NIF destinatario", "Destinatario", "Base imponible", "Tipo IVA %", "Cuota IVA",
    "Retención IRPF", "Total", "Cobrada",
  ];
  const filas = facturas
    .filter((f) => f.estado === "emitida")
    .sort((a, b) => (a.numero ?? "").localeCompare(b.numero ?? ""))
    .map((f) => [
      f.fecha ?? "", f.fechaOperacion ?? "", f.numero ?? "", f.rectificaA ? "Rectificativa" : "Completa", f.rectificaA ?? "",
      f.destinatario.nif, f.destinatario.nombre, dec(f.base), dec(f.tipoIva), dec(f.cuotaIva),
      dec(f.retencion), dec(f.total), f.cobradaEn ?? "",
    ]);
  return "\uFEFF" + [cab, ...filas].map((l) => l.map(celda).join(";")).join("\r\n") + "\r\n";
}

/** Valida un borrador antes de emitirlo. Devuelve los problemas en castellano. */
export function problemasParaEmitir(f: Factura): string[] {
  const p: string[] = [];
  if (!f.destinatario.nombre.trim()) p.push("falta el nombre del cliente");
  if (!f.destinatario.nif.trim()) p.push("falta el NIF del cliente");
  if (!f.destinatario.direccion.trim()) p.push("falta la dirección del cliente");
  if (f.lineas.length === 0) p.push("no hay ninguna línea");
  if (f.lineas.some((l) => !l.concepto.trim())) p.push("hay una línea sin concepto");
  if (f.serie === "R" && !f.rectificaA) p.push("la rectificativa no dice qué factura corrige");
  if (f.serie === "R" && !f.motivoRectificacion?.trim()) p.push("falta el motivo de la rectificación");
  if (f.serie !== "R" && f.total <= 0) p.push("el total tiene que ser mayor que 0");
  return p;
}
