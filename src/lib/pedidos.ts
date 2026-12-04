import { colaboradoras } from "./config";
import { construirPedido, type EmailEntrante } from "./construir";
import { ErrorExtraccion, extraerPedido } from "./extraer";
import { direccion, filtrarEmail } from "./filtro";
import { enviarEmail } from "./mailer";
import { avisosDe } from "./orden";
import { almacen } from "./store";
import type { DatosPedido, Pedido } from "./types";

export type { EmailEntrante };

/**
 * Lee el email con Claude y guarda el pedido. Nunca envía nada.
 * Con `filtrar` (emails que llegan solos por el buzón) primero pasa el filtro de
 * spam y emails que no son pedidos; si no lo pasa, se guarda como "descartado"
 * sin llamar a Claude. Lo pegado a mano en el panel no se filtra.
 */
export async function crearDesdeEmail(email: EmailEntrante, opciones: { filtrar?: boolean } = {}): Promise<Pedido> {
  const db = almacen();
  if (opciones.filtrar) {
    const f = filtrarEmail(email);
    if (!f.pasa) {
      const id = await db.siguienteId();
      const pedido: Pedido = { ...construirPedido(id, email, null, f.motivo), estado: "descartado" };
      await db.guardar(pedido);
      return pedido;
    }
  }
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
  await db.guardar({ ...nuevo, colaboradora: p.colaboradora, peticionEnviadaEn: p.peticionEnviadaEn });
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
