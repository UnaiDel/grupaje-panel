import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Adjunto, AdjuntoConDatos, AdjuntoEntrante } from "../adjuntos";
import type { Pedido } from "../types";
import type { Almacen } from "./index";

type Fila = {
  id: string;
  creado_en: string;
  email_de: string;
  email_asunto: string;
  email_texto: string;
  datos: Pedido["datos"];
  faltan: string[];
  estado: Pedido["estado"];
  colaboradora: number;
  orden_asunto: string;
  orden_texto: string;
  enviado_en: string | null;
  enviado_a: string | null;
  error: string | null;
  peticion_enviada_en: string | null;
  gmail_id: string | null;
};

type FilaAdjunto = { id: string; pedido_id: string; nombre: string; tipo: string; tamano: number; datos?: string | null; guardado?: boolean };

const aAdjunto = (f: FilaAdjunto): Adjunto => ({
  id: f.id,
  pedidoId: f.pedido_id,
  nombre: f.nombre,
  tipo: f.tipo,
  tamano: f.tamano,
  guardado: f.guardado ?? !!f.datos,
});

const aAdjuntoConDatos = (f: FilaAdjunto): AdjuntoConDatos => ({ ...aAdjunto(f), datos: f.datos ?? null });

const aPedido = (f: Fila): Pedido => ({
  id: f.id,
  creadoEn: f.creado_en,
  emailDe: f.email_de,
  emailAsunto: f.email_asunto,
  emailTexto: f.email_texto,
  datos: f.datos,
  faltan: f.faltan ?? [],
  estado: f.estado,
  colaboradora: f.colaboradora,
  ordenAsunto: f.orden_asunto,
  ordenTexto: f.orden_texto,
  enviadoEn: f.enviado_en,
  enviadoA: f.enviado_a,
  error: f.error,
  peticionEnviadaEn: f.peticion_enviada_en ?? null,
  gmailId: f.gmail_id ?? null,
});

const aFila = (p: Pedido): Fila => ({
  id: p.id,
  creado_en: p.creadoEn,
  email_de: p.emailDe,
  email_asunto: p.emailAsunto,
  email_texto: p.emailTexto,
  datos: p.datos,
  faltan: p.faltan,
  estado: p.estado,
  colaboradora: p.colaboradora,
  orden_asunto: p.ordenAsunto,
  orden_texto: p.ordenTexto,
  enviado_en: p.enviadoEn,
  enviado_a: p.enviadoA,
  error: p.error,
  peticion_enviada_en: p.peticionEnviadaEn,
  gmail_id: p.gmailId,
});

export class AlmacenSupabase implements Almacen {
  private db: SupabaseClient;

  constructor() {
    this.db = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
      auth: { persistSession: false },
    });
  }

  async listar() {
    const { data, error } = await this.db.from("pedidos").select("*").order("creado_en", { ascending: false }).limit(200);
    if (error) throw error;
    return (data as Fila[]).map(aPedido);
  }

  async obtener(id: string) {
    const { data, error } = await this.db.from("pedidos").select("*").eq("id", id).maybeSingle();
    if (error) throw error;
    return data ? aPedido(data as Fila) : null;
  }

  async siguienteId() {
    const { data, error } = await this.db.rpc("siguiente_id_pedido");
    if (error) throw error;
    return String(data);
  }

  async guardar(p: Pedido) {
    const { error } = await this.db.from("pedidos").upsert(aFila(p));
    if (error) throw error;
  }

  async borrar(id: string) {
    const p = await this.obtener(id);
    if (p?.gmailId) {
      const { error } = await this.db.from("papelera_gmail").upsert({ gmail_id: p.gmailId });
      if (error) throw error;
    }
    const { error } = await this.db.from("pedidos").delete().eq("id", id);
    if (error) throw error;
  }

  async papeleraPendiente() {
    const { data, error } = await this.db.from("papelera_gmail").select("gmail_id").limit(100);
    if (error) throw error;
    return (data as { gmail_id: string }[]).map((f) => f.gmail_id);
  }

  async papeleraHecha(gmailIds: string[]) {
    if (!gmailIds.length) return;
    const { error } = await this.db.from("papelera_gmail").delete().in("gmail_id", gmailIds);
    if (error) throw error;
  }

  async adjuntos(pedidoId: string) {
    // Sin el contenido ("guardado" es una columna calculada: datos no nulo).
    const { data, error } = await this.db
      .from("adjuntos")
      .select("id, pedido_id, nombre, tipo, tamano, guardado")
      .eq("pedido_id", pedidoId)
      .order("creado_en");
    if (error) throw error;
    return (data as FilaAdjunto[]).map(aAdjunto);
  }

  async adjunto(id: string) {
    const { data, error } = await this.db.from("adjuntos").select("*").eq("id", id).maybeSingle();
    if (error) throw error;
    return data ? aAdjuntoConDatos(data as FilaAdjunto) : null;
  }

  async adjuntosConDatos(pedidoId: string) {
    const { data, error } = await this.db.from("adjuntos").select("*").eq("pedido_id", pedidoId).order("creado_en");
    if (error) throw error;
    return (data as FilaAdjunto[]).map(aAdjuntoConDatos);
  }

  async guardarAdjuntos(pedidoId: string, adjuntos: AdjuntoEntrante[]) {
    if (!adjuntos.length) return;
    const { error } = await this.db
      .from("adjuntos")
      .insert(adjuntos.map((a) => ({ pedido_id: pedidoId, nombre: a.nombre, tipo: a.tipo, tamano: a.tamano, datos: a.datos })));
    if (error) throw error;
  }
}
