export type LineaFactura = {
  concepto: string;
  cantidad: number;
  /** Precio por unidad, sin IVA, en euros. */
  precio: number;
};

export type Destinatario = {
  nombre: string;
  nif: string;
  direccion: string;
  email: string;
};

/**
 * borrador: se puede editar y borrar; aún no tiene número.
 * emitida: tiene número y fecha; ya no se puede cambiar (se corrige con una rectificativa).
 */
export type EstadoFactura = "borrador" | "emitida";

export type Factura = {
  id: string;
  creadaEn: string;
  estado: EstadoFactura;
  /** "F" facturas normales, "R" rectificativas. */
  serie: string;
  /** Número completo, p. ej. F2026-0007. null en borrador. */
  numero: string | null;
  /** Fecha de expedición (AAAA-MM-DD). null en borrador. */
  fecha: string | null;
  /** Fecha de la operación (el transporte), si es distinta de la de expedición. */
  fechaOperacion: string | null;
  destinatario: Destinatario;
  lineas: LineaFactura[];
  tipoIva: number;
  /** % de retención de IRPF (0 si no aplica). */
  tipoRetencion: number;
  base: number;
  cuotaIva: number;
  retencion: number;
  total: number;
  notas: string;
  pedidoId: string | null;
  /** Si es rectificativa: número de la factura que corrige. */
  rectificaA: string | null;
  motivoRectificacion: string | null;
  cobradaEn: string | null;
};

export type Emisor = {
  nombre: string;
  nif: string;
  direccion: string;
  email: string;
  iban: string;
  tipoIva: number;
  tipoRetencion: number;
};
