import { NextResponse, type NextRequest } from "next/server";
import { asegurarSuscripcion, leerEstado, revisarBuzon, urlBase } from "@/lib/outlook";
import { almacen, explicarErrorAlmacen } from "@/lib/store";

export const dynamic = "force-dynamic";

/**
 * Comprueba que la base de datos responde. Vercel la llama una vez al día
 * (vercel.json) para que Supabase no pause el proyecto por inactividad.
 * Si hay Outlook conectado, también renueva los avisos de Microsoft y revisa
 * el buzón por si se perdió algún email. No devuelve ningún dato de pedidos.
 */
export const maxDuration = 60;

export async function GET(req: NextRequest) {
  try {
    await almacen().listar();
  } catch (e) {
    console.error("salud", e);
    return NextResponse.json({ ok: false, error: explicarErrorAlmacen(e).mensaje }, { status: 503 });
  }
  // Solo el cron de Vercel (o quien tenga CRON_SECRET) toca el buzón.
  const esCron = !process.env.CRON_SECRET || req.headers.get("authorization") === `Bearer ${process.env.CRON_SECRET}`;
  if (!esCron) return NextResponse.json({ ok: true });
  try {
    const e = await leerEstado();
    if (e) {
      await asegurarSuscripcion(e, urlBase(req.nextUrl.origin));
      const nuevos = await revisarBuzon();
      return NextResponse.json({ ok: true, outlook: { nuevos } });
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("salud outlook", e);
    return NextResponse.json({ ok: true, outlook: { error: "No se pudo revisar Outlook. Mira los logs de Vercel." } });
  }
}
