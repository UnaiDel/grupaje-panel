import { NextResponse, type NextRequest } from "next/server";
import { iguales } from "@/lib/auth";
import { normalizarAdjuntos } from "@/lib/adjuntos";
import { crearDesdeEmail } from "@/lib/pedidos";

/**
 * Entrada de emails. Cualquier servicio que reenvíe correos a un webhook
 * (Cloudflare Email Routing, Postmark, un script de Gmail...) puede llamar aquí:
 *
 *   POST /api/inbound?clave=INBOUND_SECRET
 *   { "de": "cliente@x.com", "asunto": "...", "texto": "cuerpo en texto plano",
 *     "adjuntos": [{ "nombre": "pedido.pdf", "tipo": "application/pdf", "tamano": 12345, "datos": "<base64>" }] }
 *
 * Los adjuntos son opcionales. Si uno era demasiado grande para mandarlo, puede venir
 * sin "datos": se apunta en el panel para que se abra en Gmail.
 * También acepta los nombres en inglés (from, subject, text).
 * Solo guarda el email en el panel, sin filtros y sin llamar a Claude: Claude lo
 * lee cuando se pulsa "Editar con IA". Nunca envía nada.
 */

export async function POST(req: NextRequest) {
  const secreto = process.env.INBOUND_SECRET;
  const clave = req.nextUrl.searchParams.get("clave") ?? req.headers.get("x-clave") ?? "";
  if (!secreto || !iguales(clave, secreto)) {
    return NextResponse.json({ error: "no autorizado" }, { status: 401 });
  }

  let cuerpo: Record<string, unknown>;
  try {
    cuerpo = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON no válido" }, { status: 400 });
  }
  const adjuntos = normalizarAdjuntos(cuerpo.adjuntos ?? cuerpo.attachments ?? cuerpo.Attachments);
  let texto = String(cuerpo.texto ?? cuerpo.text ?? cuerpo.TextBody ?? "").trim();
  if (!texto && adjuntos.length) texto = "(email sin texto, solo adjuntos)";
  if (!texto) return NextResponse.json({ error: "falta el texto del email" }, { status: 400 });

  const { pedido, errorAdjuntos } = await crearDesdeEmail({
    de: String(cuerpo.de ?? cuerpo.from ?? cuerpo.From ?? ""),
    asunto: String(cuerpo.asunto ?? cuerpo.subject ?? cuerpo.Subject ?? ""),
    texto,
    gmailId: cuerpo.gmailId ? String(cuerpo.gmailId) : null,
  }, adjuntos);
  return NextResponse.json({ id: pedido.id, estado: pedido.estado, adjuntos: adjuntos.length, errorAdjuntos });
}
