import { NextResponse } from "next/server";
import { almacen, explicarErrorAlmacen } from "@/lib/store";

export const dynamic = "force-dynamic";

/**
 * Comprueba que la base de datos responde. Vercel la llama una vez al día
 * (vercel.json) para que Supabase no pause el proyecto por inactividad.
 * No devuelve ningún dato de pedidos.
 */
export async function GET() {
  try {
    await almacen().listar();
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("salud", e);
    return NextResponse.json({ ok: false, error: explicarErrorAlmacen(e).mensaje }, { status: 503 });
  }
}
