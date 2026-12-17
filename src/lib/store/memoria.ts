import { construirPedido } from "../construir";
import { randomUUID } from "node:crypto";
import type { AdjuntoConDatos, AdjuntoEntrante } from "../adjuntos";
import type { Pedido } from "../types";
import type { Almacen } from "./index";

/**
 * Almacén en memoria para probar sin base de datos. Se borra al reiniciar
 * el servidor; en producción se usa Supabase.
 */
export class AlmacenMemoria implements Almacen {
  private pedidos = new Map<string, Pedido>();
  private contador = 0;

  constructor() {
    for (const p of ejemplos()) this.pedidos.set(p.id, p);
    this.contador = this.pedidos.size;
  }

  async listar() {
    return [...this.pedidos.values()].sort((a, b) => b.creadoEn.localeCompare(a.creadoEn));
  }
  async obtener(id: string) {
    return this.pedidos.get(id) ?? null;
  }
  async siguienteId() {
    this.contador += 1;
    return `P-${String(this.contador).padStart(4, "0")}`;
  }
  async guardar(p: Pedido) {
    this.pedidos.set(p.id, p);
  }
  private papelera = new Set<string>();

  async borrar(id: string) {
    const g = this.pedidos.get(id)?.gmailId;
    if (g) this.papelera.add(g);
    this.pedidos.delete(id);
    for (const [k, a] of this.archivos) if (a.pedidoId === id) this.archivos.delete(k);
  }
  async papeleraPendiente() {
    return [...this.papelera];
  }
  async papeleraHecha(gmailIds: string[]) {
    for (const g of gmailIds) this.papelera.delete(g);
  }

  private archivos = new Map<string, AdjuntoConDatos>();

  async adjuntos(pedidoId: string) {
    return (await this.adjuntosConDatos(pedidoId)).map(({ datos: _d, ...a }) => a);
  }
  async adjunto(id: string) {
    return this.archivos.get(id) ?? null;
  }
  async adjuntosConDatos(pedidoId: string) {
    return [...this.archivos.values()].filter((a) => a.pedidoId === pedidoId);
  }
  async guardarAdjuntos(pedidoId: string, adjuntos: AdjuntoEntrante[]) {
    for (const a of adjuntos) {
      const id = randomUUID();
      this.archivos.set(id, { id, pedidoId, nombre: a.nombre, tipo: a.tipo, tamano: a.tamano, guardado: !!a.datos, datos: a.datos });
    }
  }
}

function ejemplos(): Pedido[] {
  const hace = (min: number) => new Date(Date.now() - min * 60_000).toISOString();
  return [
    construirPedido(
      "P-0001",
      { de: "almacen@cliente-c.example", asunto: "Envío Vitoria - Valencia", texto: "Unai, 3 palés de 120x80, altura 90, 150 kg cada uno.\nVitoria a Valencia, recogida martes 9-12.\nTe confirmo la entrega." },
      {
        cliente: "Cliente C (ejemplo)",
        recogida: { lugar: "Vitoria-Gasteiz", direccion: null, fecha: "martes", franja: "09:00-12:00", contacto: null },
        entrega: { lugar: "Valencia", direccion: null, fecha: null, franja: null, contacto: null },
        palets: [{ cantidad: 3, largoCm: 120, anchoCm: 80, altoCm: 90, pesoKg: 150 }],
        observaciones: null,
      },
      null,
      hace(300),
    ),
    construirPedido(
      "P-0002",
      { de: "pedidos@cliente-b.example", asunto: "Palé Irun - Zaragoza", texto: "Buenos días,\nun palé europeo 120x80x60, 180 kg, de Irun a Zaragoza.\nRecoger lunes tarde (15-18h), entregar miércoles por la mañana.\nUn saludo." },
      {
        cliente: "Cliente B (ejemplo)",
        recogida: { lugar: "Irun (Gipuzkoa)", direccion: null, fecha: "lunes", franja: "15:00-18:00", contacto: null },
        entrega: { lugar: "Zaragoza", direccion: null, fecha: "miércoles", franja: "mañana", contacto: null },
        palets: [{ cantidad: 1, largoCm: 120, anchoCm: 80, altoCm: 60, pesoKg: 180 }],
        observaciones: null,
      },
      null,
      hace(60),
    ),
    construirPedido(
      "P-0003",
      { de: "logistica@cliente-a.example", asunto: "2 palés Donosti - Ceuta", texto: "Hola Unai,\nnecesitamos mover 2 palés de Donosti a Málaga. Son de 120x100 y 1,50 de alto, unos 220 kg cada uno.\nRecogida el lunes por la mañana (8 a 13h). Entrega el jueves de 9 a 14h.\nGracias." },
      {
        cliente: "Cliente A (ejemplo)",
        recogida: { lugar: "Donostia (Gipuzkoa)", direccion: null, fecha: "lunes", franja: "08:00-13:00", contacto: null },
        entrega: { lugar: "Málaga", direccion: null, fecha: "jueves", franja: "09:00-14:00", contacto: null },
        palets: [{ cantidad: 2, largoCm: 120, anchoCm: 100, altoCm: 150, pesoKg: 220 }],
        observaciones: null,
        avisos: ["El asunto dice destino 'Ceuta' pero el cuerpo dice 'Málaga'; confirma el destino con el cliente."],
      },
      null,
      hace(20),
    ),
    construirPedido(
      "P-0004",
      { de: "trafico@cliente-b.example", asunto: "Carga Vitoria - Zaragoza", texto: "Buenas,\n1 palé 120x80x90, 300 kg. Recoger mañana de 9 a 12 en Vitoria, entregar pasado en Zaragoza por la mañana.\nUn saludo." },
      null,
      null,
      hace(10),
    ),
  ];
}
