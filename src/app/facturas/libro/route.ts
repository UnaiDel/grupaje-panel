import { almacenFacturas } from "@/lib/facturas/almacen";
import { filtrarPeriodo, hoyEnEspana, libroCsv, trimestreDe } from "@/lib/facturas/calculo";

export const dynamic = "force-dynamic";

/** Libro de facturas emitidas del periodo, en CSV para Excel o la gestoría. */
export async function GET(req: Request) {
  const u = new URL(req.url);
  const hoy = trimestreDe(hoyEnEspana());
  const anio = Number(u.searchParams.get("anio")) || hoy.anio;
  const tp = u.searchParams.get("t");
  const t = tp === "todo" ? null : Number(tp) || hoy.trimestre;
  const facturas = filtrarPeriodo(await almacenFacturas().listar(), anio, t);
  const nombre = `facturas-emitidas-${anio}${t ? `-${t}T` : ""}.csv`;
  return new Response(libroCsv(facturas), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${nombre}"`,
    },
  });
}
