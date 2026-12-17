"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  borrarBorrador,
  emitir,
  guardarBorrador,
  marcarCobrada,
  nuevaRectificativa,
  nuevoBorrador,
  type CambiosBorrador,
} from "@/lib/facturas/servicio";

const numero = (v: FormDataEntryValue | null, porDefecto = 0) => {
  const n = Number(String(v ?? "").replace(",", "."));
  return Number.isFinite(n) ? n : porDefecto;
};
const texto = (v: FormDataEntryValue | null) => String(v ?? "").trim();

function cambios(f: FormData): CambiosBorrador {
  const conceptos = f.getAll("concepto");
  const cantidades = f.getAll("cantidad");
  const precios = f.getAll("precio");
  return {
    destinatario: {
      nombre: texto(f.get("nombre")),
      nif: texto(f.get("nif")).toUpperCase(),
      direccion: texto(f.get("direccion")),
      email: texto(f.get("email")),
    },
    lineas: conceptos.map((c, i) => ({ concepto: texto(c), cantidad: numero(cantidades[i], 1), precio: numero(precios[i]) })),
    tipoIva: numero(f.get("tipo_iva"), 21),
    tipoRetencion: numero(f.get("tipo_retencion")),
    fechaOperacion: texto(f.get("fecha_operacion")) || null,
    notas: texto(f.get("notas")),
    motivoRectificacion: texto(f.get("motivo")) || null,
  };
}

const ir = (id: string, clave: "msg" | "err", m: string): never => redirect(`/facturas/${id}?${clave}=${encodeURIComponent(m)}`);

export async function accionNuevaFactura(f: FormData) {
  const pedido = texto(f.get("pedido_id")) || null;
  const id = await nuevoBorrador(pedido);
  revalidatePath("/facturas");
  redirect(`/facturas/${id}`);
}

export async function accionGuardarBorrador(f: FormData) {
  const id = texto(f.get("id"));
  await guardarBorrador(id, cambios(f));
  revalidatePath("/facturas");
  ir(id, "msg", "Borrador guardado.");
}

export async function accionEmitir(f: FormData) {
  const id = texto(f.get("id"));
  const r = await emitir(id, cambios(f));
  revalidatePath("/facturas");
  ir(id, r.ok ? "msg" : "err", r.mensaje);
}

export async function accionBorrarBorrador(f: FormData) {
  await borrarBorrador(texto(f.get("id")));
  revalidatePath("/facturas");
  redirect(`/facturas?msg=${encodeURIComponent("Borrador borrado.")}`);
}

export async function accionRectificar(f: FormData) {
  const id = await nuevaRectificativa(texto(f.get("id")));
  revalidatePath("/facturas");
  if (id) redirect(`/facturas/${id}`);
}

export async function accionCobrada(f: FormData) {
  const id = texto(f.get("id"));
  await marcarCobrada(id, f.get("cobrada") === "si");
  revalidatePath("/facturas");
  redirect(`/facturas/${id}`);
}
