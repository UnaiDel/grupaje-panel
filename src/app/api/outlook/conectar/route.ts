import { NextResponse, type NextRequest } from "next/server";
import { outlookConfigurado, urlAutorizacion, urlBase } from "@/lib/outlook";

export const dynamic = "force-dynamic";

/** Botón "Conectar Outlook": manda a iniciar sesión en Microsoft. Protegido por la contraseña del panel. */
export async function GET(req: NextRequest) {
  if (!outlookConfigurado()) {
    return NextResponse.redirect(new URL(`/?err=${encodeURIComponent("Faltan OUTLOOK_CLIENT_ID y OUTLOOK_CLIENT_SECRET en Vercel.")}`, req.url));
  }
  const state = crypto.randomUUID();
  const res = NextResponse.redirect(urlAutorizacion(state, urlBase(req.nextUrl.origin)));
  res.cookies.set("outlook_state", state, { httpOnly: true, secure: true, sameSite: "lax", maxAge: 600, path: "/" });
  return res;
}
