import { modoDemo } from "../config";
import type { Adjunto, AdjuntoConDatos, AdjuntoEntrante } from "../adjuntos";
import type { Pedido } from "../types";
import { AlmacenMemoria } from "./memoria";
import { AlmacenSupabase } from "./supabase";

export interface Almacen {
  listar(): Promise<Pedido[]>;
  obtener(id: string): Promise<Pedido | null>;
  siguienteId(): Promise<string>;
  guardar(p: Pedido): Promise<void>;
  /** Borra el pedido; si tiene gmailId, lo apunta en la cola de la papelera de Gmail. */
  borrar(id: string): Promise<void>;
  /** Ids de Gmail que el script tiene que mandar a la papelera. */
  papeleraPendiente(): Promise<string[]>;
  /** El script confirma que ya los ha mandado a la papelera. */
  papeleraHecha(gmailIds: string[]): Promise<void>;
  /** Adjuntos del email de un pedido, sin el contenido. */
  adjuntos(pedidoId: string): Promise<Adjunto[]>;
  /** Un adjunto con su contenido en base64 (null si no existe). */
  adjunto(id: string): Promise<AdjuntoConDatos | null>;
  /** Todos los adjuntos de un pedido con su contenido (para que los lea Claude). */
  adjuntosConDatos(pedidoId: string): Promise<AdjuntoConDatos[]>;
  guardarAdjuntos(pedidoId: string, adjuntos: AdjuntoEntrante[]): Promise<void>;
}

// En globalThis para que el modo demo no pierda los pedidos entre recargas de Next.
const g = globalThis as unknown as { __almacenGrupaje?: Almacen };

export function almacen(): Almacen {
  if (!g.__almacenGrupaje) g.__almacenGrupaje = modoDemo().almacen ? new AlmacenMemoria() : new AlmacenSupabase();
  return g.__almacenGrupaje;
}

/** Explica en castellano por qué falla la base de datos, para mostrarlo en el panel. */
export function explicarErrorAlmacen(e: unknown): { mensaje: string; detalle: string } {
  const err = (e ?? {}) as { message?: string; code?: string; hint?: string };
  const detalle = [err.code, err.message, err.hint].filter(Boolean).join(" · ") || String(e);
  const texto = `${err.code ?? ""} ${err.message ?? ""}`.toLowerCase();
  let mensaje = "No se puede conectar con la base de datos.";
  if (texto.includes("pgrst205") || texto.includes("42p01") || texto.includes("does not exist") || texto.includes("could not find the table")) {
    mensaje = "La tabla de pedidos no existe en Supabase. Ejecuta supabase/schema.sql en el SQL Editor.";
  } else if (texto.includes("42501") || texto.includes("permission denied")) {
    mensaje = "La clave de Supabase no tiene permisos sobre la tabla. Ejecuta los GRANT del final de supabase/schema.sql en el SQL Editor.";
  } else if (texto.includes("invalid api key") || texto.includes("jwt") || texto.includes("401")) {
    mensaje = "La clave de Supabase no es válida. Revisa SUPABASE_SERVICE_ROLE_KEY en Vercel (tiene que ser la secreta / service_role).";
  } else if (texto.includes("supabaseurl")) {
    mensaje = "La dirección de Supabase no es válida. Revisa SUPABASE_URL en Vercel.";
  } else if (texto.includes("fetch failed") || texto.includes("enotfound") || texto.includes("540")) {
    mensaje =
      "Supabase no responde. Lo más probable es que el proyecto esté en pausa por inactividad (pasa en el plan gratis): entra en supabase.com/dashboard, abre el proyecto y pulsa \"Restore project\". Si no está en pausa, revisa SUPABASE_URL en Vercel.";
  }
  return { mensaje, detalle };
}
