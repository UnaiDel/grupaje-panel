import { construirPedido } from "../construir";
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

  private ajustes = new Map<string, unknown>();
  private procesados = new Set<string>();
  async leerAjuste<T>(clave: string) {
    return (this.ajustes.get(clave) as T | undefined) ?? null;
  }
  async guardarAjuste(clave: string, valor: unknown) {
    this.ajustes.set(clave, valor);
  }
  async marcarProcesado(idExterno: string) {
    if (this.procesados.has(idExterno)) return false;
    this.procesados.add(idExterno);
    return true;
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
    {
      ...construirPedido(
        "P-0004",
        { de: "Ofertas <no-reply@tienda.example>", asunto: "¡Solo hoy! 30% en impresoras", texto: "Aprovecha nuestras ofertas de oficina.\nSi no quieres recibir más emails, darse de baja aquí." },
        null,
        "Lo envía una dirección automática (no-reply, avisos, boletines).",
        hace(10),
      ),
      estado: "descartado",
    },
  ];
}
