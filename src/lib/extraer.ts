import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { bloquesParaClaude, leeLaIA, type AdjuntoConDatos } from "./adjuntos";
import type { DatosPedido } from "./types";

const PuntoSchema = z.object({
  lugar: z.string().nullable().describe("Población (y provincia si viene). null si no aparece."),
  direccion: z.string().nullable().describe("Calle, polígono, nave... tal cual venga. null si no aparece."),
  fecha: z.string().nullable().describe("Día tal como lo dice el email, p. ej. 'lunes 30/11'. null si no aparece."),
  franja: z.string().nullable().describe("Horario, p. ej. '08:00-13:00'. null si no aparece."),
  contacto: z.string().nullable().describe("Persona o teléfono de contacto en ese punto. null si no aparece."),
});

const PedidoSchema = z.object({
  cliente: z.string().nullable().describe("Empresa o persona que hace el pedido."),
  recogida: PuntoSchema,
  entrega: PuntoSchema,
  palets: z
    .array(
      z.object({
        cantidad: z.number().describe("Número de palés iguales en esta línea."),
        largoCm: z.number().describe("Largo en centímetros (0 si no aparece)."),
        anchoCm: z.number().describe("Ancho en centímetros (0 si no aparece)."),
        altoCm: z.number().describe("Alto en centímetros (0 si no aparece)."),
        pesoKg: z.number().nullable().describe("Peso de CADA palé en kg. Si el email da el total, divídelo. null si no aparece."),
      }),
    )
    .describe("Una línea por cada grupo de palés con las mismas medidas."),
  observaciones: z
    .string()
    .nullable()
    .describe(
      "Indicaciones del cliente útiles para el transportista (tipo de mercancía, plataforma, cita previa...). Solo lo que diga el email. NO pongas aquí dudas, contradicciones ni comentarios tuyos. null si no hay.",
    ),
  avisos: z
    .array(z.string())
    .describe(
      "Avisos internos para quien revisa, nunca para el transportista. SOLO problemas que podrían hacer que la carga vaya mal: contradicciones (p. ej. asunto y cuerpo con destinos distintos) o un lugar tan vago que no se puede planificar (solo un país). Máximo 3, frases cortas. Lista vacía si no hay nada de eso, que es lo normal.",
    ),
});

const SISTEMA = `Lees emails de pedidos de grupaje (transporte de palés compartido) en español y extraes los datos.
Reglas:
- Copia solo lo que diga el email. Si un dato no aparece, usa null (o 0 en medidas); nunca lo inventes.
- Convierte medidas a centímetros: "1,20 x 0,80" son 120 x 80; "1,50 de alto" son 150.
- El peso va por palé: si el email da un peso total para varios palés iguales, divídelo entre el número de palés.
- "observaciones" es para el transportista: solo indicaciones del cliente sobre la carga. Las dudas o contradicciones que veas (asunto vs. cuerpo, fechas imposibles, datos raros) van en "avisos", que solo ve quien revisa. Si hay contradicción, usa el dato del cuerpo del email y explícalo en "avisos".
- En "avisos" NO pongas: falta de dirección exacta, días de la semana sin fecha ("lunes" es suficiente), pesos aproximados ("unos 220 kg" es normal), cliente sin nombre de empresa, ni ningún dato que falte (eso ya se detecta aparte). Ante la duda, no avises.
- Las abreviaturas habituales: Donosti = Donostia, Bilbo = Bilbao, Gasteiz = Vitoria-Gasteiz.
- Origen y destino: "de X a Y", "X - Y", "desde X hasta Y" o "X → Y" significan recogida en X y entrega en Y.
- Muchos emails están dictados por voz y les faltan palabras o signos: "de Donostia Austria" es "de Donostia a Austria" (recogida Donostia, entrega Austria). Si tras el origen aparece otro lugar sin preposición, ese lugar es el destino.
- "lugar" es solo una población, provincia o país. Nunca pongas un segundo lugar (otra ciudad o un país distinto) en "direccion": "direccion" es solo calle, polígono o nave.
- Horas habladas: "de 8:00 a 1:00 de la tarde" es 08:00-13:00; "a las 2 de la tarde" es 14:00.
- Si de verdad no sabes cuál es el origen y cuál el destino, pon tu mejor interpretación y explícalo en "avisos".
- El email puede traer adjuntos (PDF o fotos) antes del texto del email. Muchas veces el pedido viene ahí (una orden de carga, un albarán, una foto de una nota): úsalos igual que el texto. Si el texto y un adjunto se contradicen, usa el adjunto y explícalo en "avisos".
- Ignora los adjuntos que no son un pedido de transporte (facturas, logos, firmas, publicidad). Si el único contenido es una factura u otro documento que no pide ningún transporte, deja los datos vacíos y di en "avisos" qué es ese documento.`;

export class ErrorExtraccion extends Error {}

export async function extraerPedido(
  email: { de: string; asunto: string; texto: string },
  adjuntos: AdjuntoConDatos[] = [],
): Promise<DatosPedido> {
  if (!process.env.ANTHROPIC_API_KEY) {
    throw new ErrorExtraccion("Falta ANTHROPIC_API_KEY: no se puede leer el email automáticamente.");
  }
  const client = new Anthropic();

  const respuesta = await client.beta.messages.parse({
    // El modelo más económico de Claude. Haiku no tiene modelo de reserva si rechaza un email.
    model: "claude-haiku-5-5",
    max_tokens: 16000,
    output_config: { effort: "medium", format: betaZodOutputFormat(PedidoSchema) },
    system: SISTEMA,
    messages: [{ role: "user", content: contenidoParaClaude(email, adjuntos) }],
  });

  if (respuesta.stop_reason === "refusal") {
    throw new ErrorExtraccion("Claude no ha procesado este email. Revísalo a mano.");
  }
  if (respuesta.stop_reason === "max_tokens" || !respuesta.parsed_output) {
    throw new ErrorExtraccion("No se ha podido leer el pedido de este email.");
  }
  return respuesta.parsed_output;
}

/** Los adjuntos que Claude sabe leer (PDF e imágenes) y, después, el email en texto (la API recomienda los documentos antes del texto). */
export function contenidoParaClaude(email: { de: string; asunto: string; texto: string }, adjuntos: AdjuntoConDatos[]) {
  const bloques = bloquesParaClaude(adjuntos);
  const otros = adjuntos.filter((a) => !a.datos || !leeLaIA(a.tipo)).map((a) => a.nombre);
  const lista = adjuntos.length
    ? `\n\nAdjuntos: ${adjuntos.map((a) => a.nombre).join(", ")}.` +
      (bloques.length ? ` Van antes de este texto ${bloques.length === 1 ? "el que puedes leer" : `los ${bloques.length} que puedes leer`}.` : "") +
      (otros.length ? ` No puedes ver: ${otros.join(", ")}.` : "")
    : "";
  return [
    ...bloques,
    { type: "text" as const, text: `<email>\nDe: ${email.de}\nAsunto: ${email.asunto}\n\n${email.texto}\n</email>${lista}` },
  ];
}
