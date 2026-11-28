import type { Colaboradora, ConfigCubicaje } from "./types";

function num(v: string | undefined, porDefecto: number): number {
  const n = v ? Number(v) : NaN;
  return Number.isFinite(n) && n > 0 ? n : porDefecto;
}

export function configCubicaje(): ConfigCubicaje {
  return {
    largoCm: num(process.env.ESTANDAR_LARGO_CM, 120),
    anchoCm: num(process.env.ESTANDAR_ANCHO_CM, 80),
    altoCm: num(process.env.ESTANDAR_ALTO_CM, 60),
    factorKgM3: num(process.env.FACTOR_CUBICAJE_KG_M3, 333),
  };
}

/**
 * COLABORADORAS es un JSON: [{"nombre":"Transportes X","email":"trafico@x.com"}, ...]
 * La primera es la que se elige por defecto.
 */
export function colaboradoras(): Colaboradora[] {
  try {
    const lista = JSON.parse(process.env.COLABORADORAS ?? "[]");
    if (Array.isArray(lista) && lista.length > 0) {
      return lista.map((c) => ({ nombre: String(c.nombre ?? ""), email: String(c.email ?? "") }));
    }
  } catch {
    // valor mal escrito: se usan los marcadores de abajo
  }
  return [
    { nombre: "Colaboradora 1", email: "" },
    { nombre: "Colaboradora 2", email: "" },
  ];
}

export function firma(): string {
  return process.env.FIRMA ?? "Unai";
}

export function modoDemo(): { almacen: boolean; envio: boolean } {
  return {
    almacen: !(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY),
    envio: !(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS),
  };
}
