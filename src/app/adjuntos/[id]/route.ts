import { almacen } from "@/lib/store";

export const dynamic = "force-dynamic";

/** Abre un adjunto de un email. Va detrás de la contraseña del panel (middleware). */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const a = await almacen().adjunto(id);
  if (!a) return new Response("No existe ese adjunto.", { status: 404 });
  if (!a.datos) return new Response("Este adjunto era demasiado grande y no se guardó en el panel. Ábrelo en Gmail.", { status: 404 });
  const nombre = a.nombre.replace(/["\\\r\n]/g, "_");
  return new Response(Buffer.from(a.datos, "base64"), {
    headers: {
      "Content-Type": a.tipo,
      // inline: los PDF y las fotos se abren en el navegador; el resto se descarga.
      "Content-Disposition": `inline; filename="${nombre.replace(/[^\x20-\x7e]/g, "_")}"; filename*=UTF-8''${encodeURIComponent(a.nombre)}`,
      "X-Content-Type-Options": "nosniff",
      // Un adjunto nunca ejecuta nada en el dominio del panel (p. ej. un .html o .svg malicioso).
      "Content-Security-Policy": "sandbox; default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'",
      "Cache-Control": "private, max-age=3600",
    },
  });
}
