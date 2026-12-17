/** Adjuntos de los emails: qué se acepta, qué lee Claude y cómo se le manda. */

export type Adjunto = {
  id: string;
  pedidoId: string;
  nombre: string;
  tipo: string;
  /** Tamaño del archivo original en bytes. */
  tamano: number;
  /** false si el archivo era demasiado grande y solo está en Gmail. */
  guardado: boolean;
};

export type AdjuntoConDatos = Adjunto & { datos: string | null };

/** Adjunto tal como llega a /api/inbound. */
export type AdjuntoEntrante = { nombre: string; tipo: string; tamano: number; datos: string | null };

export const MAX_ADJUNTOS = 10;
/** Lo que Claude lee de un email como mucho (los primeros que quepan). */
export const MAX_ADJUNTOS_IA = 5;

const IMAGENES = ["image/jpeg", "image/png", "image/gif", "image/webp"] as const;
type TipoImagen = (typeof IMAGENES)[number];

export function leeLaIA(tipo: string): boolean {
  return tipo === "application/pdf" || (IMAGENES as readonly string[]).includes(tipo);
}

function limpiarBase64(v: unknown): string | null {
  if (typeof v !== "string" || !v) return null;
  const s = v.replace(/^data:[^,]*,/, "").replace(/\s+/g, "");
  return /^[A-Za-z0-9+/]+=*$/.test(s) ? s : null;
}

/** Valida los adjuntos que manda el script de Gmail (o cualquier otro webhook). */
export function normalizarAdjuntos(v: unknown): AdjuntoEntrante[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter((a): a is Record<string, unknown> => !!a && typeof a === "object")
    .slice(0, MAX_ADJUNTOS)
    .map((a) => {
      const datos = limpiarBase64(a.datos ?? a.content ?? a.Content);
      const tipo = String(a.tipo ?? a.contentType ?? a.ContentType ?? "application/octet-stream").toLowerCase().split(";")[0].trim();
      const tamanoDado = Number(a.tamano ?? a.size ?? 0);
      return {
        nombre: String(a.nombre ?? a.name ?? a.Name ?? "adjunto").slice(0, 200) || "adjunto",
        tipo: tipo || "application/octet-stream",
        tamano: Number.isFinite(tamanoDado) && tamanoDado > 0 ? Math.round(tamanoDado) : datos ? Math.floor((datos.length * 3) / 4) : 0,
        datos,
      };
    });
}

type Bloque =
  | { type: "document"; source: { type: "base64"; media_type: "application/pdf"; data: string }; title: string }
  | { type: "image"; source: { type: "base64"; media_type: TipoImagen; data: string } };

/** Los adjuntos que Claude puede leer, como bloques de contenido para la API. */
export function bloquesParaClaude(adjuntos: AdjuntoConDatos[]): Bloque[] {
  return adjuntos
    .filter((a) => a.datos && leeLaIA(a.tipo))
    .slice(0, MAX_ADJUNTOS_IA)
    .map((a) =>
      a.tipo === "application/pdf"
        ? { type: "document" as const, source: { type: "base64" as const, media_type: "application/pdf" as const, data: a.datos! }, title: a.nombre }
        : { type: "image" as const, source: { type: "base64" as const, media_type: a.tipo as TipoImagen, data: a.datos! } },
    );
}

export function tamanoLegible(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1).replace(".", ",")} MB`;
}
