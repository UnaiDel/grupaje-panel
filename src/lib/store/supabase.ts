import { createClient, type SupabaseClient } from "@supabase/supabase-js";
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
};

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

  async leerAjuste<T>(clave: string) {
    const { data, error } = await this.db.from("ajustes").select("valor").eq("clave", clave).maybeSingle();
    if (error) throw error;
    return (data?.valor as T | undefined) ?? null;
  }

  async guardarAjuste(clave: string, valor: unknown) {
    if (valor === null) {
      const { error } = await this.db.from("ajustes").delete().eq("clave", clave);
      if (error) throw error;
      return;
    }
    const { error } = await this.db.from("ajustes").upsert({ clave, valor, actualizado_en: new Date().toISOString() });
    if (error) throw error;
  }

  async marcarProcesado(idExterno: string) {
    const { error } = await this.db.from("emails_procesados").insert({ id: idExterno });
    if (!error) return true;
    if (error.code === "23505") return false; // ya estaba
    throw error;
  }
}
