import { calcularCubicaje, fmt } from "../cubicaje";
import { configCubicaje } from "../config";
import { direccion } from "../direccion";
import { almacen } from "../store";
import { almacenFacturas } from "./almacen";
import { calcularTotales, hoyEnEspana, problemasParaEmitir } from "./calculo";
import { emisor, emisorIncompleto } from "./emisor";
import type { Pedido } from "../types";
import type { Destinatario, Factura, LineaFactura } from "./tipos";

type Resultado = { ok: true; id: string; mensaje: string } | { ok: false; id: string; mensaje: string };

function vacia(): Factura {
  const e = emisor();
  return {
    id: crypto.randomUUID(),
    creadaEn: new Date().toISOString(),
    estado: "borrador",
    serie: "F",
    numero: null,
    fecha: null,
    fechaOperacion: null,
    destinatario: { nombre: "", nif: "", direccion: "", email: "" },
    lineas: [{ concepto: "", cantidad: 1, precio: 0 }],
    tipoIva: e.tipoIva,
    tipoRetencion: e.tipoRetencion,
    base: 0,
    cuotaIva: 0,
    retencion: 0,
    total: 0,
    notas: "",
    pedidoId: null,
    rectificaA: null,
    motivoRectificacion: null,
    cobradaEn: null,
  };
}

const normal = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");

/** Busca en facturas anteriores los datos fiscales de un cliente con ese nombre o email. */
export function datosConocidos(facturas: Factura[], nombre: string, email: string): Destinatario | null {
  const n = normal(nombre);
  const m = normal(email);
  const f = facturas.find(
    (x) => x.destinatario.nif && ((n && normal(x.destinatario.nombre) === n) || (m && normal(x.destinatario.email) === m)),
  );
  return f ? { ...f.destinatario } : null;
}

/** Concepto de la factura a partir del pedido: ruta, palés y kg. */
export function conceptoDePedido(p: Pedido): string {
  if (!p.datos) return `Transporte de grupaje (pedido ${p.id})`;
  const c = (l: string | null) => (l ?? "?").split(" (")[0];
  const cub = calcularCubicaje(p.datos.palets, configCubicaje());
  const kg = cub.pesoTasableKg == null ? "" : `, ${fmt(cub.pesoTasableKg)} kg${cub.porCubicaje ? " tasables por cubicaje" : ""}`;
  return `Transporte de grupaje ${c(p.datos.recogida.lugar)} - ${c(p.datos.entrega.lugar)} (${cub.totalPalets} palé${cub.totalPalets === 1 ? "" : "s"}${kg}). Pedido ${p.id}`;
}

export async function nuevoBorrador(pedidoId: string | null): Promise<string> {
  const f = vacia();
  if (pedidoId) {
    const p = await almacen().obtener(pedidoId);
    if (p) {
      const email = direccion(p.emailDe);
      const nombre = p.datos?.cliente ?? "";
      const conocido = datosConocidos(await almacenFacturas().listar(), nombre, email);
      f.pedidoId = p.id;
      f.destinatario = conocido ?? { nombre, nif: "", direccion: "", email: email.includes("@") ? email : "" };
      f.lineas = [{ concepto: conceptoDePedido(p), cantidad: 1, precio: 0 }];
      if (p.enviadoEn) f.fechaOperacion = hoyEnEspana(new Date(p.enviadoEn));
    }
  }
  await almacenFacturas().guardar(f);
  return f.id;
}

export type CambiosBorrador = {
  destinatario: Destinatario;
  lineas: LineaFactura[];
  tipoIva: number;
  tipoRetencion: number;
  fechaOperacion: string | null;
  notas: string;
  motivoRectificacion: string | null;
};

export async function guardarBorrador(id: string, c: CambiosBorrador): Promise<Factura | null> {
  const db = almacenFacturas();
  const f = await db.obtener(id);
  if (!f || f.estado !== "borrador") return null;
  const lineas = c.lineas.filter((l) => l.concepto.trim() || l.precio !== 0);
  const nueva: Factura = {
    ...f,
    destinatario: c.destinatario,
    lineas,
    tipoIva: c.tipoIva,
    tipoRetencion: c.tipoRetencion,
    fechaOperacion: c.fechaOperacion,
    notas: c.notas,
    motivoRectificacion: f.serie === "R" ? c.motivoRectificacion : null,
    ...calcularTotales(lineas, c.tipoIva, c.tipoRetencion),
  };
  await db.guardar(nueva);
  return nueva;
}

/** Le da número y fecha de hoy. A partir de aquí ya no se puede cambiar. */
export async function emitir(id: string, c: CambiosBorrador): Promise<Resultado> {
  const f = await guardarBorrador(id, c);
  if (!f) return { ok: false, id, mensaje: "Esta factura ya está emitida o no existe." };
  const faltaEmisor = emisorIncompleto();
  if (faltaEmisor.length) {
    return { ok: false, id, mensaje: `Faltan tus datos fiscales en Vercel: ${faltaEmisor.join(", ")}. Borrador guardado.` };
  }
  const problemas = problemasParaEmitir(f);
  if (problemas.length) return { ok: false, id, mensaje: `No se puede emitir: ${problemas.join(", ")}. Borrador guardado.` };

  const fecha = hoyEnEspana();
  const numero = await almacenFacturas().siguienteNumero(f.serie, Number(fecha.slice(0, 4)));
  await almacenFacturas().guardar({ ...f, estado: "emitida", numero, fecha });
  return { ok: true, id, mensaje: `Factura ${numero} emitida.` };
}

/** Crea un borrador de rectificativa (serie R) con las líneas en negativo, para corregir una emitida. */
export async function nuevaRectificativa(id: string): Promise<string | null> {
  const db = almacenFacturas();
  const o = await db.obtener(id);
  if (!o || o.estado !== "emitida") return null;
  const lineas = o.lineas.map((l) => ({ ...l, cantidad: -l.cantidad }));
  const r: Factura = {
    ...vacia(),
    serie: "R",
    destinatario: { ...o.destinatario },
    lineas,
    tipoIva: o.tipoIva,
    tipoRetencion: o.tipoRetencion,
    fechaOperacion: o.fechaOperacion,
    pedidoId: o.pedidoId,
    rectificaA: o.numero,
    motivoRectificacion: "",
    ...calcularTotales(lineas, o.tipoIva, o.tipoRetencion),
  };
  await db.guardar(r);
  return r.id;
}

export async function marcarCobrada(id: string, cobrada: boolean): Promise<void> {
  const db = almacenFacturas();
  const f = await db.obtener(id);
  if (!f || f.estado !== "emitida") return;
  await db.guardar({ ...f, cobradaEn: cobrada ? hoyEnEspana() : null });
}

export async function borrarBorrador(id: string): Promise<void> {
  await almacenFacturas().borrarBorrador(id);
}
