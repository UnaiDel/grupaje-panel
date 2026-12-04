import { NextResponse, type NextRequest } from "next/server";
import { COOKIE_SESION, huella, iguales } from "@/lib/auth";

export async function middleware(req: NextRequest) {
  const password = process.env.APP_PASSWORD;
  // Sin APP_PASSWORD (solo en local) no se pide contraseña.
  if (!password) return NextResponse.next();

  const cookie = req.cookies.get(COOKIE_SESION)?.value ?? "";
  if (iguales(cookie, await huella(password))) return NextResponse.next();

  const url = req.nextUrl.clone();
  url.pathname = "/login";
  url.search = "";
  return NextResponse.redirect(url);
}

export const config = {
  // /api/inbound tiene su propia clave; /login tiene que verse sin sesión; /api/salud no da datos;
  // /api/outlook/aviso lo llama Microsoft y se comprueba con el clientState de la suscripción.
  matcher: ["/((?!login|api/inbound|api/salud|api/outlook/aviso|_next/static|_next/image|favicon.ico).*)"],
};
