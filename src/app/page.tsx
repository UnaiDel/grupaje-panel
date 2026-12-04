import Link from "next/link";
import { accionDesconectarOutlook, accionEnviar, accionGuardar, accionNuevoPedido, accionReleer, accionRevisarOutlook } from "./acciones";
import { BotonEnviar } from "./BotonEnviar";
import { Cargando } from "./Cargando";
import { colaboradoras, configCubicaje, modoDemo } from "@/lib/config";
import { calcularCubicaje, fmt } from "@/lib/cubicaje";
import { avisosDe } from "@/lib/orden";
import { leerEstado, outlookConfigurado } from "@/lib/outlook";
import { almacen, explicarErrorAlmacen } from "@/lib/store";
import type { Estado, Pedido, Punto } from "@/lib/types";

export const dynamic = "force-dynamic";

const ETIQUETA: Record<Estado, string> = {
  pendiente: "Pendiente de revisar",
  faltan_datos: "Faltan datos",
  enviado: "Enviada",
  error: "No se pudo leer",
  descartado: "Descartado",
};

function Estado({ estado }: { estado: Estado }) {
  return <span className={`estado estado-${estado}`}>{ETIQUETA[estado]}</span>;
}

function fecha(iso: string) {
  return new Date(iso).toLocaleString("es-ES", { timeZone: "Europe/Madrid", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}

function ruta(p: Pedido) {
  if (!p.datos) return p.emailAsunto || "Email sin leer";
  const c = (l: string | null) => (l ?? "?").split(" (")[0];
  return `${c(p.datos.recogida.lugar)} → ${c(p.datos.entrega.lugar)}`;
}

export default async function Panel({
  searchParams,
}: {
  searchParams: Promise<{ id?: string; nuevo?: string; msg?: string; err?: string }>;
}) {
  const q = await searchParams;
  let pedidos: Pedido[];
  try {
    pedidos = await almacen().listar();
  } catch (e) {
    console.error("listar pedidos", e);
    const { mensaje, detalle } = explicarErrorAlmacen(e);
    return (
      <main className="contenedor" style={{ paddingTop: 40 }}>
        <div className="tarjeta">
          <h1>No se pueden cargar los pedidos</h1>
          <p className="aviso aviso-error" role="alert">{mensaje}</p>
          <p className="tenue">Detalle técnico: {detalle}</p>
        </div>
      </main>
    );
  }
  const sel = q.nuevo ? null : pedidos.find((p) => p.id === q.id) ?? pedidos[0] ?? null;
  const demo = modoDemo();
  let outlook: { cuenta: string } | null = null;
  let outlookError = false;
  if (outlookConfigurado()) {
    try {
      outlook = await leerEstado();
    } catch (e) {
      console.error("leer estado outlook", e);
      outlookError = true;
    }
  }
  const cuenta = (e: Estado) => pedidos.filter((p) => p.estado === e).length;
  const activos = pedidos.filter((p) => p.estado !== "descartado");
  const descartados = pedidos.filter((p) => p.estado === "descartado");
  const fila = (p: Pedido) => (
    <Link key={p.id} href={`/?id=${p.id}`} className={`fila${sel?.id === p.id ? " fila-activa" : ""}`}>
      <span className="fila-arriba">
        <span className="fila-ruta">{ruta(p)}</span>
        <Estado estado={p.estado} />
      </span>
      <span className="tenue">
        {p.id} · {p.datos?.cliente ?? p.emailDe} · {fecha(p.creadoEn)}
      </span>
    </Link>
  );

  return (
    <div className="app">
      <header className="cabecera">
        <div className="contenedor cabecera-fila">
          <div>
            <div className="titulo-app">Pedidos de grupaje</div>
            {(demo.almacen || demo.envio) && (
              <div className="demo">
                Modo demo: {demo.almacen && "los pedidos se borran al reiniciar"}
                {demo.almacen && demo.envio && " · "}
                {demo.envio && "no se envía ningún email"}
              </div>
            )}
            {outlookConfigurado() && (
              <div className="buzon">
                {outlookError ? (
                  <span className="falta">Outlook: falta ejecutar supabase/migraciones/003_outlook.sql en Supabase</span>
                ) : outlook ? (
                  <>
                    <span>Buzón conectado: <b>{outlook.cuenta}</b></span>
                    <form action={accionRevisarOutlook} className="en-linea">
                      <button className="enlace" data-modo="leer">Revisar ahora</button>
                      <Cargando modo="leer" />
                    </form>
                    <form action={accionDesconectarOutlook} className="en-linea">
                      <button className="enlace">Desconectar</button>
                    </form>
                  </>
                ) : (
                  <a href="/api/outlook/conectar" className="enlace">Conectar Outlook</a>
                )}
              </div>
            )}
          </div>
          <div className="contadores">
            <span><b>{cuenta("pendiente")}</b> por revisar</span>
            <span><b>{cuenta("faltan_datos") + cuenta("error")}</b> con problemas</span>
            <span><b>{cuenta("enviado")}</b> enviadas</span>
            <Link href="/?nuevo=1" className="boton boton-secundario">Pegar email</Link>
          </div>
        </div>
      </header>

      <main className="contenedor columnas">
        <nav aria-label="Pedidos" className="tarjeta bandeja">
          {activos.length === 0 && <p className="vacio">Aún no hay pedidos.</p>}
          {activos.map(fila)}
          {descartados.length > 0 && (
            <details className="descartados" open={sel?.estado === "descartado"}>
              <summary>
                Descartados por el filtro ({descartados.length})
                <span className="tenue"> · spam y emails que no son pedidos</span>
              </summary>
              {descartados.map(fila)}
            </details>
          )}
        </nav>

        <section className="detalle">
          {q.msg && <p className="aviso aviso-ok" role="status">{q.msg}</p>}
          {q.err && <p className="aviso aviso-error" role="alert">{q.err}</p>}
          {sel ? <Detalle p={sel} /> : <NuevoPedido />}
        </section>
      </main>
    </div>
  );
}

function NuevoPedido() {
  return (
    <form action={accionNuevoPedido} className="tarjeta formulario">
      <h1>Pegar un email de pedido</h1>
      <p className="tenue">Claude lo lee y prepara la orden. No se envía nada hasta que tú lo apruebes.</p>
      <label htmlFor="de">De</label>
      <input id="de" name="de" type="text" placeholder="cliente@empresa.com" />
      <label htmlFor="asunto">Asunto</label>
      <input id="asunto" name="asunto" type="text" />
      <label htmlFor="texto">Texto del email</label>
      <textarea id="texto" name="texto" rows={12} required />
      <div className="botones">
        <button type="submit" className="boton boton-primario">Leer pedido</button>
        <Cargando modo="leer" />
      </div>
    </form>
  );
}

function PuntoTarjeta({ titulo, p }: { titulo: string; p: Punto }) {
  const cuando = [p.fecha, p.franja].filter(Boolean).join(" · ");
  return (
    <div className="tarjeta punto">
      <div className="etiqueta">{titulo}</div>
      <div className="punto-lugar">{p.lugar ?? <span className="falta">Sin indicar</span>}</div>
      {p.direccion && <div>{p.direccion}</div>}
      <div className="punto-cuando">{cuando || <span className="falta">Horario sin indicar</span>}</div>
      {p.contacto && <div className="tenue">Contacto: {p.contacto}</div>}
    </div>
  );
}

function Detalle({ p }: { p: Pedido }) {
  const cfg = configCubicaje();
  const lista = colaboradoras();
  const enviado = p.estado === "enviado";

  return (
    <>
      <div className="tarjeta cabecera-pedido">
        <div>
          <div className="tenue">
            {p.id} · recibido {fecha(p.creadoEn)} · de {p.emailDe || "(sin remitente)"}
          </div>
          <h1>{ruta(p)}</h1>
        </div>
        <Estado estado={p.estado} />
      </div>

      {p.estado === "descartado" && (
        <div className="aviso aviso-atencion" role="status">
          <b>El filtro lo ha descartado:</b> {p.error} No se ha gastado Claude en leerlo.
          <form action={accionReleer} className="en-linea">
            <input type="hidden" name="id" value={p.id} />
            <button className="boton boton-secundario" data-modo="leer">Sí es un pedido, leerlo</button>
            <Cargando modo="leer" />
          </form>
        </div>
      )}
      {p.error && p.estado !== "descartado" && (
        <div className="aviso aviso-error" role="alert">
          {p.error}
          <form action={accionReleer} className="en-linea">
            <input type="hidden" name="id" value={p.id} />
            <button className="boton boton-secundario">Volver a leer</button>
            <Cargando modo="leer" />
          </form>
        </div>
      )}
      {p.faltan.length > 0 && !enviado && (
        <div className="aviso aviso-error" role="status">
          <b>Faltan datos:</b> {p.faltan.join(", ")}. Pídeselos al cliente o complétalos en la orden antes de enviarla.
        </div>
      )}

      {avisosDe(p.datos).length > 0 && !enviado && (
        <div className="aviso aviso-atencion" role="status">
          <b>Revisa antes de enviar</b> (esto no va en la orden):
          <ul>
            {avisosDe(p.datos).map((a, i) => <li key={i}>{a}</li>)}
          </ul>
        </div>
      )}

      {p.datos && (
        <>
          <div className="dos-columnas">
            <PuntoTarjeta titulo="Recogida" p={p.datos.recogida} />
            <PuntoTarjeta titulo="Entrega" p={p.datos.entrega} />
          </div>
          <Mercancia p={p} />
        </>
      )}

      {p.datos && (
        <form action={accionGuardar} className="tarjeta orden">
          <input type="hidden" name="id" value={p.id} />
          <div className="orden-cabecera">
            <h2>Orden para la colaboradora</h2>
            <fieldset className="selector" disabled={enviado}>
              <legend className="oculto">Colaboradora</legend>
              {lista.map((c, i) => (
                <label key={i} className="opcion">
                  <input type="radio" name="colaboradora" value={i} defaultChecked={i === p.colaboradora} />
                  <span>{c.nombre}{c.email ? "" : " (sin email)"}</span>
                </label>
              ))}
            </fieldset>
          </div>
          <label htmlFor="asunto-orden">Asunto</label>
          <input id="asunto-orden" name="asunto" defaultValue={p.ordenAsunto} readOnly={enviado} />
          <label htmlFor="texto-orden">Texto</label>
          <textarea id="texto-orden" name="texto" defaultValue={p.ordenTexto} rows={18} readOnly={enviado} className="mono" />

          {enviado ? (
            <p className="aviso aviso-ok">Enviada el {fecha(p.enviadoEn!)} a {p.enviadoA}.</p>
          ) : (
            <>
            {avisosDe(p.datos).length > 0 && (
              <label className="casilla">
                <input type="checkbox" name="avisos_revisados" value="si" />
                <span>He revisado los avisos de arriba (p. ej. confirmado el destino con el cliente)</span>
              </label>
            )}
            <div className="botones">
              <BotonEnviar accion={accionEnviar} />
              <button type="submit" data-modo="guardar" formAction={accionGuardar} className="boton boton-secundario">Guardar cambios</button>
              <button type="submit" data-modo="leer" formAction={accionReleer} className="boton boton-secundario">Volver a leer el email</button>
              <Cargando />
            </div>
            </>
          )}
        </form>
      )}

      <details className="tarjeta original">
        <summary>Email original del cliente</summary>
        <div className="tenue">Asunto: {p.emailAsunto || "(sin asunto)"}</div>
        <pre>{p.emailTexto}</pre>
      </details>
      <p className="tenue pie">
        Estándar {cfg.largoCm}×{cfg.anchoCm}×{cfg.altoCm} cm · factor de cubicaje {cfg.factorKgM3} kg/m³
      </p>
    </>
  );
}

function Mercancia({ p }: { p: Pedido }) {
  const cfg = configCubicaje();
  const c = calcularCubicaje(p.datos!.palets, cfg);
  return (
    <div className="tarjeta">
      <h2>Mercancía y cubicaje</h2>
      <div className="tabla-caja">
        <table>
          <thead>
            <tr>
              <th>Palés</th><th>Medidas (cm)</th><th>Peso real</th><th>m³</th><th>Medida</th><th>Peso tasable</th>
            </tr>
          </thead>
          <tbody>
            {c.lineas.map((l, i) => (
              <tr key={i}>
                <td>{l.palet.cantidad}</td>
                <td>{l.palet.largoCm} × {l.palet.anchoCm} × {l.palet.altoCm}</td>
                <td>{l.pesoRealKg == null ? <span className="falta">Sin indicar</span> : `${fmt(l.pesoRealKg)} kg`}</td>
                <td>{fmt(l.m3, 2)}</td>
                <td>{l.sobresale ? <span className="etiqueta-sobresale" title={l.motivo.join(", ")}>Sobresale</span> : "Estándar"}</td>
                <td>{l.pesoTasableKg == null ? "—" : `${fmt(l.pesoTasableKg)} kg`}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className={`veredicto${c.porCubicaje ? " veredicto-cubicaje" : ""}`}>
        <b>
          {c.porCubicaje
            ? `Va por cubicaje: ${c.pesoTasableKg == null ? "?" : fmt(c.pesoTasableKg)} kg tasables`
            : c.sobresale
              ? "Sobresale, pero cobra por peso real"
              : "Medida estándar: cobra por peso real"}
        </b>
        <div>
          {c.totalPalets} palé(s) · {fmt(c.totalM3, 2)} m³ · {c.pesoRealKg == null ? "peso sin indicar" : `${fmt(c.pesoRealKg)} kg reales`}
          {c.sobresale && ` · En los palés que sobresalen se cobra el mayor entre el peso real y m³ × ${cfg.factorKgM3} kg/m³.`}
        </div>
      </div>
    </div>
  );
}
