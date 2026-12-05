import { NextResponse, type NextRequest } from "next/server";
import { iguales } from "@/lib/auth";
import { almacen } from "@/lib/store";

export const dynamic = "force-dynamic";

/**
 * Cola de emails borrados en el panel que hay que mandar a la papelera de Gmail.
 * La usa el script de Gmail (scripts/gmail-a-panel.gs) con la misma clave que /api/inbound:
 *
 *   GET  /api/papelera?clave=INBOUND_SECRET            → { "ids": ["<id de Gmail>", ...] }
 *   POST /api/papelera?clave=INBOUND_SECRET  { ids }   → los quita de la cola (ya están en la papelera)
 */
function autorizado(req: NextRequest) {
  const secreto = process.env.INBOUND_SECRET;
  const clave = req.nextUrl.searchParams.get("clave") ?? req.headers.get("x-clave") ?? "";
  return Boolean(secreto) && iguales(clave, secreto!);
}

export async function GET(req: NextRequest) {
  if (!autorizado(req)) return NextResponse.json({ error: "no autorizado" }, { status: 401 });
  return NextResponse.json({ ids: await almacen().papeleraPendiente() });
}

export async function POST(req: NextRequest) {
  if (!autorizado(req)) return NextResponse.json({ error: "no autorizado" }, { status: 401 });
  let cuerpo: { ids?: unknown };
  try {
    cuerpo = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON no válido" }, { status: 400 });
  }
  const ids = Array.isArray(cuerpo.ids) ? cuerpo.ids.map(String) : [];
  await almacen().papeleraHecha(ids);
  return NextResponse.json({ ok: true, quitados: ids.length });
}
