import { modoDemo } from "../config";
import type { Pedido } from "../types";
import { AlmacenMemoria } from "./memoria";
import { AlmacenSupabase } from "./supabase";

export interface Almacen {
  listar(): Promise<Pedido[]>;
  obtener(id: string): Promise<Pedido | null>;
  siguienteId(): Promise<string>;
  guardar(p: Pedido): Promise<void>;
}

// En globalThis para que el modo demo no pierda los pedidos entre recargas de Next.
const g = globalThis as unknown as { __almacenGrupaje?: Almacen };

export function almacen(): Almacen {
  if (!g.__almacenGrupaje) g.__almacenGrupaje = modoDemo().almacen ? new AlmacenMemoria() : new AlmacenSupabase();
  return g.__almacenGrupaje;
}
