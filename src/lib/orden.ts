import { calcularCubicaje, fmt } from "./cubicaje";
import type { ConfigCubicaje, DatosPedido, Punto } from "./types";

/** Avisos internos del pedido (no van en la orden). */
export function avisosDe(d: DatosPedido | null): string[] {
  return (d?.avisos ?? []).map((a) => a.trim()).filter(Boolean);
}

/** Lista de datos imprescindibles que no vienen en el email. */
export function datosQueFaltan(d: DatosPedido): string[] {
  const faltan: string[] = [];
  if (!d.recogida.lugar) faltan.push("lugar de recogida");
  if (!d.recogida.fecha && !d.recogida.franja) faltan.push("fecha u horario de recogida");
  if (!d.entrega.lugar) faltan.push("lugar de entrega");
  if (!d.entrega.fecha && !d.entrega.franja) faltan.push("fecha u horario de entrega");
  if (d.palets.length === 0) faltan.push("palés");
  d.palets.forEach((p, i) => {
    const n = d.palets.length > 1 ? ` (línea ${i + 1})` : "";
    if (!(p.largoCm > 0 && p.anchoCm > 0 && p.altoCm > 0)) faltan.push(`medidas del palé${n}`);
    if (p.pesoKg == null) faltan.push(`peso del palé${n}`);
  });
  return faltan;
}

function corto(lugar: string | null): string {
  return (lugar ?? "?").split(" (")[0];
}

function punto(titulo: string, p: Punto): string {
  const cuando = [p.fecha, p.franja].filter(Boolean).join(" · ") || "[PENDIENTE]";
  const lineas = [titulo, [p.lugar ?? "[PENDIENTE]", p.direccion].filter(Boolean).join(" · "), cuando];
  if (p.contacto) lineas.push(`Contacto: ${p.contacto}`);
  return lineas.join("\n");
}

export function generarOrden(
  id: string,
  d: DatosPedido,
  cfg: ConfigCubicaje,
  firma: string,
): { asunto: string; texto: string } {
  const c = calcularCubicaje(d.palets, cfg);
  const lineasPalets = c.lineas.map((l) => {
    const p = l.palet;
    const peso = p.pesoKg == null ? "peso sin indicar" : `${fmt(p.pesoKg)} kg/palé`;
    return `${p.cantidad} palé(s) de ${p.largoCm}x${p.anchoCm}x${p.altoCm} cm, ${peso}${l.sobresale ? " (fuera de medida)" : ""}`;
  });
  const total = [
    c.pesoRealKg == null ? null : `${fmt(c.pesoRealKg)} kg`,
    `${fmt(c.totalM3, 2)} m³`,
  ].filter(Boolean).join(" · ");

  const partes = [
    "Hola,",
    "Os pasamos una carga de grupaje:",
    punto("RECOGIDA", d.recogida),
    punto("ENTREGA", d.entrega),
    ["MERCANCÍA", ...lineasPalets, `Total: ${c.totalPalets} palé(s) · ${total}`].join("\n"),
  ];
  if (d.observaciones) partes.push(`OBSERVACIONES\n${d.observaciones}`);
  partes.push(`Ref.: ${id}\nGracias,\n${firma}`);

  return {
    asunto: `Recogida ${corto(d.recogida.lugar)} → ${corto(d.entrega.lugar)} · ${id}`,
    texto: partes.join("\n\n"),
  };
}
