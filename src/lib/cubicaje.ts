import type { ConfigCubicaje, Palet } from "./types";

export type LineaCubicaje = {
  palet: Palet;
  m3: number;
  sobresale: boolean;
  motivo: string[];
  pesoRealKg: number | null;
  pesoVolumenKg: number;
  pesoTasableKg: number | null;
  porCubicaje: boolean;
};

export type ResultadoCubicaje = {
  lineas: LineaCubicaje[];
  totalPalets: number;
  totalM3: number;
  pesoRealKg: number | null;
  pesoTasableKg: number | null;
  sobresale: boolean;
  porCubicaje: boolean;
};

/**
 * Un palé es estándar si su base cabe en largo×ancho (girado también vale)
 * y no pasa de la altura estándar. Si sobresale, se cobra el mayor entre
 * el peso real y m³ × factor.
 */
export function calcularCubicaje(palets: Palet[], cfg: ConfigCubicaje): ResultadoCubicaje {
  const lineas = palets.map((p): LineaCubicaje => {
    const cantidad = Math.max(1, Math.round(p.cantidad));
    const m3 = ((p.largoCm * p.anchoCm * p.altoCm) / 1_000_000) * cantidad;
    const mayor = Math.max(p.largoCm, p.anchoCm);
    const menor = Math.min(p.largoCm, p.anchoCm);
    const baseMayor = Math.max(cfg.largoCm, cfg.anchoCm);
    const baseMenor = Math.min(cfg.largoCm, cfg.anchoCm);

    const motivo: string[] = [];
    if (mayor > baseMayor || menor > baseMenor) motivo.push(`base ${p.largoCm}×${p.anchoCm}`);
    if (p.altoCm > cfg.altoCm) motivo.push(`alto ${p.altoCm} cm`);
    const sobresale = motivo.length > 0;

    const pesoRealKg = p.pesoKg == null ? null : p.pesoKg * cantidad;
    const pesoVolumenKg = m3 * cfg.factorKgM3;
    let pesoTasableKg: number | null;
    let porCubicaje = false;
    if (sobresale) {
      porCubicaje = pesoRealKg == null || pesoVolumenKg > pesoRealKg;
      pesoTasableKg = Math.max(pesoRealKg ?? 0, pesoVolumenKg);
    } else {
      pesoTasableKg = pesoRealKg;
    }
    return { palet: { ...p, cantidad }, m3, sobresale, motivo, pesoRealKg, pesoVolumenKg, pesoTasableKg, porCubicaje };
  });

  const suma = (xs: (number | null)[]) => (xs.some((x) => x == null) ? null : xs.reduce<number>((a, b) => a + (b ?? 0), 0));

  return {
    lineas,
    totalPalets: lineas.reduce((a, l) => a + l.palet.cantidad, 0),
    totalM3: lineas.reduce((a, l) => a + l.m3, 0),
    pesoRealKg: suma(lineas.map((l) => l.pesoRealKg)),
    pesoTasableKg: suma(lineas.map((l) => l.pesoTasableKg)),
    sobresale: lineas.some((l) => l.sobresale),
    porCubicaje: lineas.some((l) => l.porCubicaje),
  };
}

export function fmt(n: number, decimales = 0): string {
  return n.toLocaleString("es-ES", { minimumFractionDigits: decimales, maximumFractionDigits: decimales });
}
