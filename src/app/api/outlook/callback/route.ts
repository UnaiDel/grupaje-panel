import { NextResponse, type NextRequest } from "next/server";
import { completarConexion, urlBase } from "@/lib/outlook";

export const dynamic = "force-dynamic";

/** Vuelta de Microsoft tras iniciar sesión. */
export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const volver = (tipo: "msg" | "err", texto: string) => {
    const res = NextResponse.redirect(new URL(`/?${tipo}=${encodeURIComponent(texto)}`, req.url));
    res.cookies.delete("outlook_state");
    return res;
  };
  if (p.get("error")) return volver("err", `Microsoft: ${p.get("error_description") ?? p.get("error")}`);
  const state = req.cookies.get("outlook_state")?.value;
  if (!state || state !== p.get("state") || !p.get("code")) return volver("err", "La conexión con Outlook ha caducado. Pulsa otra vez en Conectar Outlook.");
  try {
    const cuenta = await completarConexion(p.get("code")!, urlBase(req.nextUrl.origin));
    return volver("msg", `Outlook conectado (${cuenta}). Los emails nuevos entrarán solos al panel.`);
  } catch (e) {
    console.error("outlook callback", e);
    return volver("err", `No se pudo conectar Outlook: ${e instanceof Error ? e.message : String(e)}`);
  }
}
