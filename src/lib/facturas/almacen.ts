import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { modoDemo } from "../config";
import { formatoNumero } from "./calculo";
import type { Factura } from "./tipos";

export interface AlmacenFacturas {
  listar(): Promise<Factura[]>;
  obtener(id: string): Promise<Factura | null>;
  dePedido(pedidoId: string): Promise<Factura[]>;
  guardar(f: Factura): Promise<void>;
  /** Solo borradores: una factura emitida no se borra nunca. */
  borrarBorrador(id: string): Promise<void>;
  /** Siguiente número correlativo de la serie en ese año (sin huecos ni repetidos). */
  siguienteNumero(serie: string, anio: number): Promise<string>;
}

class MemoriaFacturas implements AlmacenFacturas {
  private f = new Map<string, Factura>();
  private contadores = new Map<string, number>();
  async listar() {
    return [...this.f.values()].sort((a, b) => b.creadaEn.localeCompare(a.creadaEn));
  }
  async obtener(id: string) {
    return this.f.get(id) ?? null;
  }
  async dePedido(pedidoId: string) {
    return (await this.listar()).filter((f) => f.pedidoId === pedidoId);
  }
  async guardar(f: Factura) {
    this.f.set(f.id, f);
  }
  async borrarBorrador(id: string) {
    if (this.f.get(id)?.estado === "borrador") this.f.delete(id);
  }
  async siguienteNumero(serie: string, anio: number) {
    const k = `${serie}${anio}`;
    const n = (this.contadores.get(k) ?? 0) + 1;
    this.contadores.set(k, n);
    return formatoNumero(serie, anio, n);
  }
}

type Fila = {
  id: string;
  creada_en: string;
  estado: Factura["estado"];
  serie: string;
  numero: string | null;
  fecha: string | null;
  fecha_operacion: string | null;
  destinatario: Factura["destinatario"];
  lineas: Factura["lineas"];
  tipo_iva: number;
  tipo_retencion: number;
  base: number;
  cuota_iva: number;
  retencion: number;
  total: number;
  notas: string;
  pedido_id: string | null;
  rectifica_a: string | null;
  motivo_rectificacion: string | null;
  cobrada_en: string | null;
};

const aFactura = (r: Fila): Factura => ({
  id: r.id,
  creadaEn: r.creada_en,
  estado: r.estado,
  serie: r.serie,
  numero: r.numero,
  fecha: r.fecha,
  fechaOperacion: r.fecha_operacion,
  destinatario: r.destinatario,
  lineas: r.lineas ?? [],
  tipoIva: Number(r.tipo_iva),
  tipoRetencion: Number(r.tipo_retencion),
  base: Number(r.base),
  cuotaIva: Number(r.cuota_iva),
  retencion: Number(r.retencion),
  total: Number(r.total),
  notas: r.notas ?? "",
  pedidoId: r.pedido_id,
  rectificaA: r.rectifica_a,
  motivoRectificacion: r.motivo_rectificacion,
  cobradaEn: r.cobrada_en,
});

const aFila = (f: Factura): Fila => ({
  id: f.id,
  creada_en: f.creadaEn,
  estado: f.estado,
  serie: f.serie,
  numero: f.numero,
  fecha: f.fecha,
  fecha_operacion: f.fechaOperacion,
  destinatario: f.destinatario,
  lineas: f.lineas,
  tipo_iva: f.tipoIva,
  tipo_retencion: f.tipoRetencion,
  base: f.base,
  cuota_iva: f.cuotaIva,
  retencion: f.retencion,
  total: f.total,
  notas: f.notas,
  pedido_id: f.pedidoId,
  rectifica_a: f.rectificaA,
  motivo_rectificacion: f.motivoRectificacion,
  cobrada_en: f.cobradaEn,
});

class SupabaseFacturas implements AlmacenFacturas {
  private db: SupabaseClient = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false },
  });
  async listar() {
    const { data, error } = await this.db.from("facturas").select("*").order("creada_en", { ascending: false }).limit(2000);
    if (error) throw error;
    return (data as Fila[]).map(aFactura);
  }
  async obtener(id: string) {
    const { data, error } = await this.db.from("facturas").select("*").eq("id", id).maybeSingle();
    if (error) throw error;
    return data ? aFactura(data as Fila) : null;
  }
  async dePedido(pedidoId: string) {
    const { data, error } = await this.db.from("facturas").select("*").eq("pedido_id", pedidoId).order("creada_en");
    if (error) throw error;
    return (data as Fila[]).map(aFactura);
  }
  async guardar(f: Factura) {
    const { error } = await this.db.from("facturas").upsert(aFila(f));
    if (error) throw error;
  }
  async borrarBorrador(id: string) {
    const { error } = await this.db.from("facturas").delete().eq("id", id).eq("estado", "borrador");
    if (error) throw error;
  }
  async siguienteNumero(serie: string, anio: number) {
    const { data, error } = await this.db.rpc("siguiente_numero_factura", { p_serie: serie, p_anio: anio });
    if (error) throw error;
    return formatoNumero(serie, anio, Number(data));
  }
}

const g = globalThis as unknown as { __almacenFacturas?: AlmacenFacturas };

export function almacenFacturas(): AlmacenFacturas {
  if (!g.__almacenFacturas) g.__almacenFacturas = modoDemo().almacen ? new MemoriaFacturas() : new SupabaseFacturas();
  return g.__almacenFacturas;
}
