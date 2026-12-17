import Link from "next/link";
import { Navegacion } from "../Navegacion";
import { accionNuevaFactura } from "./acciones";
import { modoDemo } from "@/lib/config";
import { almacenFacturas } from "@/lib/facturas/almacen";
import { euros, filtrarPeriodo, hoyEnEspana, resumir, trimestreDe } from "@/lib/facturas/calculo";
import { emisorIncompleto } from "@/lib/facturas/emisor";
import { explicarErrorAlmacen } from "@/lib/store";
import type { Factura } from "@/lib/facturas/tipos";

export const dynamic = "force-dynamic";

function fechaCorta(iso: string) {
  const [a, m, d] = iso.split("-");
  return `${d}/${m}/${a}`;
}

export default async function Facturas({
  searchParams,
}: {
  searchParams: Promise<{ anio?: string; t?: string; msg?: string }>;
}) {
  const q = await searchParams;
  let todas: Factura[];
  try {
    todas = await almacenFacturas().listar();
  } catch (e) {
    const { mensaje, detalle } = explicarErrorAlmacen(e);
    const sinTabla = /facturas|pgrst205|42p01/i.test(detalle);
    return (
      <main className="contenedor" style={{ paddingTop: 40 }}>
        <div className="tarjeta">
          <h1>No se pueden cargar las facturas</h1>
          <p className="aviso aviso-error" role="alert">
            {sinTabla ? "Falta crear las tablas de facturas: ejecuta supabase/migraciones/007_facturas.sql en el SQL Editor de Supabase." : mensaje}
          </p>
          <p className="tenue">Detalle técnico: {detalle}</p>
        </div>
      </main>
    );
  }

  const hoy = trimestreDe(hoyEnEspana());
  const anio = Number(q.anio) || hoy.anio;
  const t = q.t === "todo" ? null : Number(q.t) || hoy.trimestre;
  const periodo = filtrarPeriodo(todas, anio, t);
  const r = resumir(periodo);
  const borradores = todas.filter((f) => f.estado === "borrador");
  const anios = [...new Set([hoy.anio, ...todas.filter((f) => f.fecha).map((f) => trimestreDe(f.fecha!).anio)])].sort((a, b) => b - a);
  const faltaEmisor = emisorIncompleto();
  const nombrePeriodo = t ? `${t}º trimestre de ${anio}` : `año ${anio}`;
  const enlace = (a: number, tt: number | "todo") => `/facturas?anio=${a}&t=${tt}`;

  return (
    <div className="app">
      <header className="cabecera">
        <div className="contenedor cabecera-fila">
          <div>
            <div className="titulo-app">Facturas</div>
            {modoDemo().almacen && <div className="demo">Modo demo: las facturas se borran al reiniciar</div>}
          </div>
          <Navegacion activa="facturas" />
        </div>
      </header>

      <main className="contenedor facturas">
        {q.msg && <p className="aviso aviso-ok" role="status">{q.msg}</p>}
        {faltaEmisor.length > 0 && (
          <p className="aviso aviso-atencion" role="status">
            Para emitir facturas faltan tus datos fiscales. Añade en Vercel: <b>{faltaEmisor.join(", ")}</b> (ver .env.example).
          </p>
        )}
        <p className="aviso aviso-atencion">
          Estas facturas <b>no se envían a TicketBAI</b>. En Gipuzkoa las facturas oficiales tienen que salir de un software TicketBAI (por ejemplo, el de tu gestoría). Usa esto como control y para pasarles los datos.
        </p>

        <div className="barra">
          <form action={accionNuevaFactura}>
            <button type="submit" className="boton boton-primario">Nueva factura</button>
          </form>
          <span className="tenue">O créala desde un pedido enviado, con el botón «Crear factura».</span>
        </div>

        {borradores.length > 0 && (
          <section className="tarjeta">
            <h2>Borradores ({borradores.length})</h2>
            <Lista facturas={borradores} />
          </section>
        )}

        <section className="tarjeta">
          <div className="orden-cabecera">
            <h2>Seguimiento para Hacienda · {nombrePeriodo}</h2>
            <a className="boton boton-secundario" href={`/facturas/libro?anio=${anio}&t=${t ?? "todo"}`}>
              Descargar libro (Excel/CSV)
            </a>
          </div>
          <div className="periodos" role="group" aria-label="Periodo">
            {anios.map((a) => (
              <Link key={a} href={enlace(a, t ?? "todo")} className={a === anio ? "chip chip-activo" : "chip"}>{a}</Link>
            ))}
            <span className="separador" />
            {[1, 2, 3, 4].map((n) => (
              <Link key={n} href={enlace(anio, n)} className={t === n ? "chip chip-activo" : "chip"}>{n}T</Link>
            ))}
            <Link href={enlace(anio, "todo")} className={t == null ? "chip chip-activo" : "chip"}>Año entero</Link>
          </div>

          <div className="cifras">
            <div className="cifra"><span className="etiqueta">Facturas</span><b>{r.facturas}</b></div>
            <div className="cifra"><span className="etiqueta">Base imponible</span><b>{euros(r.base)}</b></div>
            <div className="cifra"><span className="etiqueta">IVA repercutido</span><b>{euros(r.cuotaIva)}</b><span className="tenue">para el modelo 303</span></div>
            {r.retencion !== 0 && <div className="cifra"><span className="etiqueta">Retenciones</span><b>{euros(r.retencion)}</b></div>}
            <div className="cifra"><span className="etiqueta">Total facturado</span><b>{euros(r.total)}</b></div>
            <div className="cifra"><span className="etiqueta">Sin cobrar</span><b>{r.sinCobrar}</b></div>
          </div>
          <p className="tenue">
            Hacienda Foral de Gipuzkoa, IVA trimestral (modelo 303): 1T, 2T y 3T hasta el 25 del mes siguiente al trimestre; 4T hasta el 30 de enero. Confirma las fechas exactas con tu gestoría.
          </p>
          {periodo.length > 0 ? <Lista facturas={periodo} /> : <p className="vacio">No hay facturas emitidas en este periodo.</p>}
        </section>
      </main>
    </div>
  );
}

function Lista({ facturas }: { facturas: Factura[] }) {
  return (
    <div className="tabla-caja">
      <table>
        <thead>
          <tr><th>Número</th><th>Fecha</th><th>Cliente</th><th>Base</th><th>IVA</th><th>Total</th><th>Cobro</th></tr>
        </thead>
        <tbody>
          {facturas.map((f) => (
            <tr key={f.id}>
              <td><Link href={`/facturas/${f.id}`}>{f.numero ?? "Borrador"}</Link>{f.rectificaA && <span className="tenue"> · rectifica {f.rectificaA}</span>}</td>
              <td>{f.fecha ? fechaCorta(f.fecha) : "—"}</td>
              <td>{f.destinatario.nombre || <span className="falta">Sin cliente</span>}</td>
              <td>{euros(f.base)}</td>
              <td>{euros(f.cuotaIva)}</td>
              <td><b>{euros(f.total)}</b></td>
              <td>{f.estado === "borrador" ? "—" : f.cobradaEn ? <span className="estado estado-enviado">Cobrada</span> : f.total > 0 ? <span className="estado estado-sin_leer">Pendiente</span> : "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
