"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { aprobarYEnviar, crearDesdeEmail, guardarOrden, releer } from "@/lib/pedidos";

function cambios(f: FormData) {
  return {
    asunto: String(f.get("asunto") ?? ""),
    texto: String(f.get("texto") ?? ""),
    colaboradora: Number(f.get("colaboradora") ?? 0),
  };
}

export async function accionNuevoPedido(f: FormData) {
  const texto = String(f.get("texto") ?? "").trim();
  if (!texto) redirect("/?nuevo=1");
  const p = await crearDesdeEmail({
    de: String(f.get("de") ?? "").trim(),
    asunto: String(f.get("asunto") ?? "").trim(),
    texto,
  });
  revalidatePath("/");
  redirect(`/?id=${p.id}`);
}

export async function accionGuardar(f: FormData) {
  const id = String(f.get("id"));
  await guardarOrden(id, cambios(f));
  revalidatePath("/");
  redirect(`/?id=${id}&msg=${encodeURIComponent("Cambios guardados.")}`);
}

export async function accionEnviar(f: FormData) {
  const id = String(f.get("id"));
  const r = await aprobarYEnviar(id, cambios(f));
  revalidatePath("/");
  redirect(`/?id=${id}&${r.ok ? "msg" : "err"}=${encodeURIComponent(r.mensaje)}`);
}

export async function accionReleer(f: FormData) {
  const id = String(f.get("id"));
  await releer(id);
  revalidatePath("/");
  redirect(`/?id=${id}&msg=${encodeURIComponent("Email leído de nuevo.")}`);
}

/** Un único action para el formulario de la orden; el botón pulsado manda _modo. */
export async function accionPedido(f: FormData) {
  const modo = String(f.get("_modo") ?? "");
  if (modo === "enviar") return accionEnviar(f);
  if (modo === "leer") return accionReleer(f);
  return accionGuardar(f);
}
