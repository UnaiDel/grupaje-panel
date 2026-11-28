import nodemailer from "nodemailer";
import { modoDemo } from "./config";

export type ResultadoEnvio = { ok: boolean; simulado?: boolean; mensaje: string };

export async function enviarEmail(m: { para: string; asunto: string; texto: string }): Promise<ResultadoEnvio> {
  if (modoDemo().envio) {
    console.info(`[demo] No se envía (falta SMTP). Para: ${m.para || "(sin email)"} · ${m.asunto}`);
    return { ok: true, simulado: true, mensaje: "Modo demo: marcado como enviado, pero no ha salido ningún email." };
  }
  if (!m.para) return { ok: false, mensaje: "Esta colaboradora no tiene email configurado." };

  const transporte = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT ?? 465),
    secure: Number(process.env.SMTP_PORT ?? 465) === 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });
  try {
    await transporte.sendMail({
      from: process.env.SMTP_FROM ?? process.env.SMTP_USER,
      to: m.para,
      bcc: process.env.SMTP_COPIA || undefined,
      subject: m.asunto,
      text: m.texto,
    });
    return { ok: true, mensaje: `Enviado a ${m.para}.` };
  } catch (e) {
    console.error("enviarEmail", e);
    return { ok: false, mensaje: "No se ha podido enviar el email. Revisa la configuración SMTP." };
  }
}
