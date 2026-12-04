"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { desconectar, revisarBuzon } from "@/lib/outlook";
import { aprobarYEnviar, crearDesdeEmail, guardarOrden, releer } from "@/lib/pedidos";

function cambios(f: FormData) {
  return {
    asunto: String(f.get("asunto") ?? ""),
    texto: String(f.get("texto") ?? ""),
    colaboradora: Number(f.get("colaboradora") ?? 0),
    avisosRevisados: f.get("avisos_revisados") === "si",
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


export async function accionRevisarOutlook() {
  let destino: string;
  try {
    const n = await revisarBuzon();
    destino = `/?msg=${encodeURIComponent(n ? `${n} email(s) nuevo(s) del buzón.` : "No hay emails nuevos en el buzón.")}`;
  } catch (e) {
    console.error("revisar outlook", e);
    destino = `/?err=${encodeURIComponent("No se pudo revisar Outlook. Prueba a desconectarlo y conectarlo otra vez.")}`;
  }
  revalidatePath("/");
  redirect(destino);
}

export async function accionDesconectarOutlook() {
  await desconectar();
  revalidatePath("/");
  redirect(`/?msg=${encodeURIComponent("Outlook desconectado. Ya no entran emails del buzón.")}`)
}
