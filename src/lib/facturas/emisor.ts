import type { Emisor } from "./tipos";

function porcentaje(v: string | undefined, porDefecto: number): number {
  const n = v == null || v === "" ? NaN : Number(v.replace(",", "."));
  return Number.isFinite(n) && n >= 0 ? n : porDefecto;
}

/** Tus datos fiscales, de las variables EMISOR_* (ver .env.example). */
export function emisor(): Emisor {
  return {
    nombre: process.env.EMISOR_NOMBRE ?? "",
    nif: process.env.EMISOR_NIF ?? "",
    direccion: process.env.EMISOR_DIRECCION ?? "",
    email: process.env.EMISOR_EMAIL ?? "",
    iban: process.env.EMISOR_IBAN ?? "",
    tipoIva: porcentaje(process.env.FACTURA_IVA, 21),
    tipoRetencion: porcentaje(process.env.FACTURA_RETENCION, 0),
  };
}

export function emisorIncompleto(e = emisor()): string[] {
  const f: string[] = [];
  if (!e.nombre) f.push("EMISOR_NOMBRE");
  if (!e.nif) f.push("EMISOR_NIF");
  if (!e.direccion) f.push("EMISOR_DIRECCION");
  return f;
}
