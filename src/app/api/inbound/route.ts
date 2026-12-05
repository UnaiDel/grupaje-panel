import { NextResponse, type NextRequest } from "next/server";
import { iguales } from "@/lib/auth";
import { crearDesdeEmail } from "@/lib/pedidos";

/**
 * Entrada de emails. Cualquier servicio que reenvíe correos a un webhook
 * (Cloudflare Email Routing, Postmark, un script de Gmail...) puede llamar aquí:
 *
 *   POST /api/inbound?clave=INBOUND_SECRET
 *   { "de": "cliente@x.com", "asunto": "...", "texto": "cuerpo en texto plano" }
 *
 * También acepta los nombres en inglés (from, subject, text).
 * Solo crea el pedido en el panel: nunca envía nada. Antes de gastar Claude pasa
 * un filtro (src/lib/filtro.ts); lo que no parece un pedido va a "Descartados".
 */
// Leer el email con Claude puede tardar unos segundos.
export const maxDuration = 60;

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
  const texto = String(cuerpo.texto ?? cuerpo.text ?? cuerpo.TextBody ?? "").trim();
  if (!texto) return NextResponse.json({ error: "falta el texto del email" }, { status: 400 });

  const pedido = await crearDesdeEmail({
    de: String(cuerpo.de ?? cuerpo.from ?? cuerpo.From ?? ""),
    asunto: String(cuerpo.asunto ?? cuerpo.subject ?? cuerpo.Subject ?? ""),
    texto,
  }, { filtrar: process.env.FILTRO_ACTIVO === "si" }); // filtro apagado salvo FILTRO_ACTIVO=si
  return NextResponse.json({
    id: pedido.id,
    estado: pedido.estado,
    ...(pedido.estado === "descartado" ? { motivo: pedido.error } : {}),
  });
}
