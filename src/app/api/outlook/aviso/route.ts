import { after, NextResponse, type NextRequest } from "next/server";
import { procesarAvisos } from "@/lib/outlook";

export const dynamic = "force-dynamic";
// Leer cada email con Claude puede tardar; Microsoft solo espera unos segundos la respuesta,
// así que se contesta enseguida y se procesa después.
export const maxDuration = 60;

/** Microsoft llama aquí cuando entra un email en el buzón conectado. */
export async function POST(req: NextRequest) {
  // Al crear la suscripción, Microsoft comprueba la URL mandando un validationToken.
  const validacion = req.nextUrl.searchParams.get("validationToken");
  if (validacion) return new NextResponse(validacion, { status: 200, headers: { "content-type": "text/plain" } });

  let cuerpo: { value?: { clientState?: string; resourceData?: { id?: string } }[] };
  try {
    cuerpo = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON no válido" }, { status: 400 });
  }
  const avisos = Array.isArray(cuerpo.value) ? cuerpo.value.slice(0, 50) : [];
  after(() => procesarAvisos(avisos).catch((e) => console.error("outlook avisos", e)));
  return new NextResponse(null, { status: 202 });
}
