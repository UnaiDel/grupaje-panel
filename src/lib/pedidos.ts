import { colaboradoras } from "./config";
import { construirPedido, type EmailEntrante } from "./construir";
import { ErrorExtraccion, extraerPedido } from "./extraer";
import { enviarEmail } from "./mailer";
import { almacen } from "./store";
import type { DatosPedido, Pedido } from "./types";

export type { EmailEntrante };

/** Lee el email con Claude y guarda el pedido. Nunca envía nada. */
export async function crearDesdeEmail(email: EmailEntrante): Promise<Pedido> {
  const db = almacen();
  const id = await db.siguienteId();
  let datos: DatosPedido | null = null;
  let error: string | null = null;
  try {
    datos = await extraerPedido(email);
  } catch (e) {
    error = e instanceof ErrorExtraccion ? e.message : "Error al leer el email. Prueba a releerlo.";
    console.error("extraerPedido", e);
  }
  const pedido = construirPedido(id, email, datos, error);
  await db.guardar(pedido);
  return pedido;
}

export async function releer(id: string): Promise<void> {
  const db = almacen();
  const p = await db.obtener(id);
  if (!p || p.estado === "enviado") return;
  let datos: DatosPedido | null = null;
  let error: string | null = null;
  try {
    datos = await extraerPedido({ de: p.emailDe, asunto: p.emailAsunto, texto: p.emailTexto });
  } catch (e) {
    error = e instanceof ErrorExtraccion ? e.message : "Error al leer el email. Prueba otra vez.";
  }
  const nuevo = construirPedido(p.id, { de: p.emailDe, asunto: p.emailAsunto, texto: p.emailTexto }, datos, error, p.creadoEn);
  await db.guardar({ ...nuevo, colaboradora: p.colaboradora });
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
  cambios: { asunto: string; texto: string; colaboradora: number },
): Promise<{ ok: boolean; mensaje: string }> {
  const db = almacen();
  const p = await db.obtener(id);
  if (!p) return { ok: false, mensaje: "No existe ese pedido." };
  if (p.estado === "enviado") return { ok: false, mensaje: "Este pedido ya se envió." };
  const destino = colaboradoras()[cambios.colaboradora];
  if (!destino) return { ok: false, mensaje: "Elige una colaboradora." };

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
