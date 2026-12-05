import { configCubicaje, firma } from "./config";
import { datosQueFaltan, generarOrden } from "./orden";
import type { DatosPedido, Pedido } from "./types";

export type EmailEntrante = { de: string; asunto: string; texto: string; gmailId?: string | null };

export function construirPedido(
  id: string,
  email: EmailEntrante,
  datos: DatosPedido | null,
  error: string | null,
  creadoEn = new Date().toISOString(),
): Pedido {
  const faltan = datos ? datosQueFaltan(datos) : [];
  const orden = datos ? generarOrden(id, datos, configCubicaje(), firma()) : { asunto: "", texto: "" };
  return {
    id,
    creadoEn,
    emailDe: email.de,
    emailAsunto: email.asunto,
    emailTexto: email.texto,
    datos,
    faltan,
    estado: !datos ? (error ? "error" : "sin_leer") : faltan.length ? "faltan_datos" : "pendiente",
    colaboradora: 0,
    ordenAsunto: orden.asunto,
    ordenTexto: orden.texto,
    enviadoEn: null,
    enviadoA: null,
    error,
    peticionEnviadaEn: null,
    gmailId: email.gmailId ?? null,
  };
}
