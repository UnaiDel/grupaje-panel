import type { AdjuntoConDatos, AdjuntoEntrante } from "./adjuntos";
import { colaboradoras } from "./config";
import { construirPedido, type EmailEntrante } from "./construir";
import { ErrorExtraccion, extraerPedido } from "./extraer";
import { direccion } from "./direccion";
import { enviarEmail } from "./mailer";
import { avisosDe } from "./orden";
import { almacen } from "./store";
import type { DatosPedido, Pedido } from "./types";

export type { EmailEntrante };

/**
 * Guarda el email tal cual, sin filtros y sin llamar a Claude.
 * Claude solo lo lee cuando Unai pulsa "Editar con IA" en el panel (ver `leerConIA`).
 */
export async function crearDesdeEmail(
  email: EmailEntrante,
  adjuntos: AdjuntoEntrante[] = [],
): Promise<{ pedido: Pedido; errorAdjuntos: string | null }> {
  const db = almacen();
  const id = await db.siguienteId();
  const pedido = construirPedido(id, email, null, null);
  await db.guardar(pedido);
  let errorAdjuntos: string | null = null;
  try {
    await db.guardarAdjuntos(id, adjuntos);
  } catch (e) {
    // El email se queda en el panel aunque fallen los adjuntos (p. ej. falta la migración 008).
    errorAdjuntos = e instanceof Error ? e.message : String(e);
    console.error(`No se han podido guardar los adjuntos de ${id}: ${errorAdjuntos}`);
  }
  return { pedido, errorAdjuntos };
}

async function adjuntosParaLeer(id: string): Promise<AdjuntoConDatos[]> {
  try {
    return await almacen().adjuntosConDatos(id);
  } catch {
    return []; // sin la migración de adjuntos se lee solo el texto
  }
}

/** Solo se llama desde el botón "Editar con IA": Claude lee el email y prepara la orden. */
export async function leerConIA(id: string): Promise<void> {
  const db = almacen();
  const p = await db.obtener(id);
  if (!p || p.estado === "enviado") return;
  let datos: DatosPedido | null = null;
  let error: string | null = null;
  try {
    datos = await extraerPedido({ de: p.emailDe, asunto: p.emailAsunto, texto: p.emailTexto }, await adjuntosParaLeer(p.id));
  } catch (e) {
    error = e instanceof ErrorExtraccion ? e.message : "Error al leer el email. Prueba otra vez.";
  }
  const nuevo = construirPedido(p.id, { de: p.emailDe, asunto: p.emailAsunto, texto: p.emailTexto, gmailId: p.gmailId }, datos, error, p.creadoEn);
  await db.guardar({ ...nuevo, colaboradora: p.colaboradora, peticionEnviadaEn: p.peticionEnviadaEn });
}

/**
 * Solo se llama desde el botón "Borrar email" (con confirmación). Se borra del panel
 * para siempre y, si entró por Gmail, queda apuntado para que el script de Gmail
 * lo mande a la papelera de Gmail en su próxima vuelta (como mucho 5 minutos).
 */
export async function borrarPedido(id: string): Promise<void> {
  await almacen().borrar(id);
}

export async function guardarOrden(id: string, cambios: { asunto: string; texto: string; colaboradora: number }) {
  const db = almacen();
  const p = await db.obtener(id);
  if (!p || p.estado === "enviado") return;
  await db.guardar({ ...p, ordenAsunto: cambios.asunto, ordenTexto: cambios.texto, colaboradora: cambios.colaboradora });
}

/** Solo se llama desde el botón "Aprobar y enviar". */
export async function aprobarYEnviar(
  id: string,
  cambios: { asunto: string; texto: string; colaboradora: number; avisosRevisados?: boolean },
): Promise<{ ok: boolean; mensaje: string }> {
  const db = almacen();
  const p = await db.obtener(id);
  if (!p) return { ok: false, mensaje: "No existe ese pedido." };
  if (p.estado === "enviado") return { ok: false, mensaje: "Este pedido ya se envió." };
  const destino = colaboradoras()[cambios.colaboradora];
  if (!destino) return { ok: false, mensaje: "Elige una colaboradora." };
  if (avisosDe(p.datos).length > 0 && !cambios.avisosRevisados) {
    await db.guardar({ ...p, ordenAsunto: cambios.asunto, ordenTexto: cambios.texto, colaboradora: cambios.colaboradora });
    return { ok: false, mensaje: "Este pedido tiene avisos sin revisar. Confírmalos con el cliente y marca la casilla antes de enviar." };
  }

  const r = await enviarEmail({ para: destino.email, asunto: cambios.asunto, texto: cambios.texto });
  if (!r.ok) {
    await db.guardar({ ...p, ...{ ordenAsunto: cambios.asunto, ordenTexto: cambios.texto, colaboradora: cambios.colaboradora } });
    return r;
  }
  await db.guardar({
    ...p,
    ordenAsunto: cambios.asunto,
    ordenTexto: cambios.texto,
    colaboradora: cambios.colaboradora,
    estado: "enviado",
    enviadoEn: new Date().toISOString(),
    enviadoA: r.simulado ? `${destino.nombre} (simulado, sin SMTP)` : `${destino.nombre} <${destino.email}>`,
  });
  return { ok: true, mensaje: r.mensaje };
}

/** Solo se llama desde el botón "Enviar al cliente": le pide los datos que faltan. */
export async function pedirDatosAlCliente(
  id: string,
  m: { asunto: string; texto: string },
): Promise<{ ok: boolean; mensaje: string }> {
  const db = almacen();
  const p = await db.obtener(id);
  if (!p) return { ok: false, mensaje: "No existe ese pedido." };
  const para = direccion(p.emailDe);
  if (!para.includes("@")) return { ok: false, mensaje: "Este pedido no tiene el email del cliente." };
  if (!m.texto.trim()) return { ok: false, mensaje: "El email al cliente está vacío." };
  const r = await enviarEmail({ para, asunto: m.asunto, texto: m.texto });
  if (!r.ok) return r;
  await db.guardar({ ...p, peticionEnviadaEn: new Date().toISOString() });
  return { ok: true, mensaje: r.simulado ? r.mensaje : `Email enviado al cliente (${para}).` };
}
