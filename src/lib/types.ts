export type Palet = {
  cantidad: number;
  largoCm: number;
  anchoCm: number;
  altoCm: number;
  /** Peso de cada palé en kg (null si el email no lo dice). */
  pesoKg: number | null;
};

export type Punto = {
  lugar: string | null;
  direccion: string | null;
  fecha: string | null;
  franja: string | null;
  contacto: string | null;
};

export type DatosPedido = {
  cliente: string | null;
  recogida: Punto;
  entrega: Punto;
  palets: Palet[];
  /** Indicaciones del cliente para el transportista. Van en la orden. */
  observaciones: string | null;
  /** Avisos internos para Unai (contradicciones, dudas). NUNCA van en la orden. */
  avisos?: string[];
};

/**
 * sin_leer: el email ha entrado pero aún no se ha pulsado "Editar con IA".
 * descartado: el filtro antiguo dijo que no parecía un pedido (ya no se usa para emails nuevos).
 */
export type Estado = "sin_leer" | "pendiente" | "faltan_datos" | "enviado" | "error" | "descartado";

export type Pedido = {
  id: string;
  creadoEn: string;
  emailDe: string;
  emailAsunto: string;
  emailTexto: string;
  datos: DatosPedido | null;
  faltan: string[];
  estado: Estado;
  colaboradora: number;
  ordenAsunto: string;
  ordenTexto: string;
  enviadoEn: string | null;
  enviadoA: string | null;
  error: string | null;
  /** Cuándo se pidió al cliente los datos que faltaban (null si no se ha pedido). */
  peticionEnviadaEn: string | null;
  /** Id del mensaje en Gmail (si entró por el script de Gmail). Sirve para mandarlo a la papelera al borrarlo. */
  gmailId: string | null;
};

export type Colaboradora = { nombre: string; email: string };

export type ConfigCubicaje = {
  largoCm: number;
  anchoCm: number;
  altoCm: number;
  /** kg que se cuentan por cada m³ cuando el palé sobresale. */
  factorKgM3: number;
};
