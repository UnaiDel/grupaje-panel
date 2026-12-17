import Link from "next/link";
import { accionBorrar, accionEnviar, accionGuardar, accionLeerConIA, accionPedirDatos } from "./acciones";
import { AutoRefresco } from "./AutoRefresco";
import { BotonConfirmar } from "./BotonConfirmar";
import { BotonEnviar } from "./BotonEnviar";
import { Cargando } from "./Cargando";
import { Navegacion } from "./Navegacion";
import { accionNuevaFactura } from "./facturas/acciones";
import { almacenFacturas } from "@/lib/facturas/almacen";
import { euros } from "@/lib/facturas/calculo";
import { colaboradoras, configCubicaje, firma, modoDemo } from "@/lib/config";
import { calcularCubicaje, fmt } from "@/lib/cubicaje";
import { avisosDe, generarPeticionDatos } from "@/lib/orden";
import { direccion } from "@/lib/direccion";
import { leeLaIA, tamanoLegible, type Adjunto } from "@/lib/adjuntos";
import { almacen, explicarErrorAlmacen } from "@/lib/store";
import type { Estado, Pedido, Punto } from "@/lib/types";

export const dynamic = "force-dynamic";

const ETIQUETA: Record<Estado, string> = {
  sin_leer: "Sin leer",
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
  if (!p.datos) return p.emailAsunto || "(sin asunto)";
  const c = (l: string | null) => (l ?? "?").split(" (")[0];
  return `${c(p.datos.recogida.lugar)} → ${c(p.datos.entrega.lugar)}`;
}

export default async function Panel({
  searchParams,
}: {
  searchParams: Promise<{ id?: string; msg?: string; err?: string }>;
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
  const sel = pedidos.find((p) => p.id === q.id) ?? pedidos[0] ?? null;
  const demo = modoDemo();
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
          </div>
          <Navegacion activa="pedidos" />
          <div className="contadores">
            <span><b>{cuenta("sin_leer")}</b> sin leer</span>
            <span><b>{cuenta("pendiente")}</b> por revisar</span>
            <span><b>{cuenta("faltan_datos") + cuenta("error")}</b> con problemas</span>
            <span><b>{cuenta("enviado")}</b> enviadas</span>
          </div>
        </div>
      </header>

      <main className="contenedor columnas">
        <AutoRefresco />
        <nav aria-label="Pedidos" className="tarjeta bandeja">
          {activos.length === 0 && <p className="vacio">Aún no hay pedidos.</p>}
          {activos.map(fila)}
          {descartados.length > 0 && (
            <details className="descartados" open={sel?.estado === "descartado"}>
              <summary>
                Descartados por el filtro antiguo ({descartados.length})
              </summary>
              {descartados.map(fila)}
            </details>
          )}
        </nav>

        <section className="detalle">
          {q.msg && <p className="aviso aviso-ok" role="status">{q.msg}</p>}
          {q.err && <p className="aviso aviso-error" role="alert">{q.err}</p>}
          {sel ? <Detalle p={sel} /> : <p className="tarjeta vacio">Aún no ha llegado ningún email.</p>}
        </section>
      </main>
    </div>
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

async function FacturasDelPedido({ p }: { p: Pedido }) {
  let facturas: Awaited<ReturnType<ReturnType<typeof almacenFacturas>["dePedido"]>> = [];
  try {
    facturas = await almacenFacturas().dePedido(p.id);
  } catch {
    // sin la migración de facturas el pedido se sigue viendo
  }
  return (
    <form action={accionNuevaFactura} className="tarjeta editar-ia">
      <input type="hidden" name="pedido_id" value={p.id} />
      <h2 style={{ margin: 0 }}>Factura</h2>
      {facturas.map((f) => (
        <Link key={f.id} href={`/facturas/${f.id}`}>
          {f.numero ?? "Borrador"} · {euros(f.total)}
        </Link>
      ))}
      <button type="submit" className="boton boton-secundario">
        {facturas.length ? "Crear otra factura" : "Crear factura"}
      </button>
      {!facturas.length && <span className="tenue">Se rellena con el cliente y la ruta de este pedido; tú pones el precio.</span>}
    </form>
  );
}

async function Adjuntos({ p }: { p: Pedido }) {
  let lista: Adjunto[] = [];
  try {
    lista = await almacen().adjuntos(p.id);
  } catch {
    return null; // sin la migración de adjuntos el email se sigue viendo
  }
  if (!lista.length) return null;
  return (
    <div className="adjuntos">
      <div className="etiqueta">Adjuntos ({lista.length})</div>
      <ul>
        {lista.map((a) => (
          <li key={a.id}>
            {a.guardado ? (
              <a href={`/adjuntos/${a.id}`} target="_blank" rel="noopener noreferrer">📎 {a.nombre}</a>
            ) : (
              <span>📎 {a.nombre}</span>
            )}
            <span className="tenue">
              {" "}· {tamanoLegible(a.tamano)}
              {!a.guardado ? " · demasiado grande, ábrelo en Gmail" : leeLaIA(a.tipo) ? " · la IA lo lee" : " · la IA no lee este tipo de archivo"}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Detalle({ p }: { p: Pedido }) {
  const cfg = configCubicaje();
  const lista = colaboradoras();
  const enviado = p.estado === "enviado";

  return (
    <>
      {/* 1. El email tal cual llegó, con su asunto */}
      <article className="tarjeta email">
        <div className="email-cabecera">
          <div>
            <div className="tenue">
              {p.id} · recibido {fecha(p.creadoEn)} · de {p.emailDe || "(sin remitente)"}
            </div>
            <h1>{p.emailAsunto || "(sin asunto)"}</h1>
          </div>
          <div className="email-acciones">
            <Estado estado={p.estado} />
            <form>
              <input type="hidden" name="id" value={p.id} />
              <BotonConfirmar
                accion={accionBorrar}
                pregunta={
                  p.gmailId
                    ? `¿Borrar el email «${p.emailAsunto || "(sin asunto)"}»? Se borra del panel para siempre y en Gmail se mueve a la papelera (en unos minutos).`
                    : `¿Borrar el email «${p.emailAsunto || "(sin asunto)"}» del panel? No se puede deshacer. En Gmail no se toca (entró antes de conectar el borrado con Gmail).`
                }
                clase="boton boton-peligro"
                modo="borrar"
              >
                Borrar email
              </BotonConfirmar>
              <Cargando modo="borrar" />
            </form>
          </div>
        </div>
        <pre className="email-texto">{p.emailTexto}</pre>
        <Adjuntos p={p} />
      </article>

      {/* 2. Claude solo lee el email al pulsar este botón */}
      {!enviado && (
        <form action={accionLeerConIA} className="tarjeta editar-ia">
          <input type="hidden" name="id" value={p.id} />
          <button type="submit" data-modo="leer" className="boton boton-primario">
            {p.datos ? "Volver a editar con IA" : "Editar con IA"}
          </button>
          <span className="tenue">
            {p.datos
              ? "Claude vuelve a leer el email y rehace la orden (se pierden los cambios que hayas hecho a mano)."
              : "Claude lee el email, saca recogida, entrega, medidas y horarios, y prepara la orden."}
          </span>
          <Cargando modo="leer" />
        </form>
      )}

      {/* 3. El resto */}
      {p.datos && <h2 className="ruta">{ruta(p)}</h2>}
      {p.error && p.estado !== "descartado" && (
        <div className="aviso aviso-error" role="alert">{p.error}</div>
      )}
      {p.faltan.length > 0 && !enviado && (
        <div className="aviso aviso-error" role="status">
          <b>Faltan datos:</b> {p.faltan.join(", ")}. Pídeselos al cliente o complétalos en la orden antes de enviarla.
        </div>
      )}
      {p.faltan.length > 0 && !enviado && <PedirDatos p={p} />}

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
              <Cargando />
            </div>
            </>
          )}
        </form>
      )}

      {enviado && <FacturasDelPedido p={p} />}

      <p className="tenue pie">
        Estándar {cfg.largoCm}×{cfg.anchoCm}×{cfg.altoCm} cm · factor de cubicaje {cfg.factorKgM3} kg/m³
      </p>
    </>
  );
}

function PedirDatos({ p }: { p: Pedido }) {
  const para = direccion(p.emailDe);
  const tieneEmail = para.includes("@");
  const m = generarPeticionDatos(p.datos, p.faltan, p.emailAsunto, firma());
  return (
    <form className="tarjeta orden pedir-datos">
      <input type="hidden" name="id" value={p.id} />
      <h2>Pedir los datos que faltan al cliente</h2>
      <p className="tenue">
        Para: {tieneEmail ? <b>{para}</b> : <span className="falta">no hay email del cliente</span>}
        {p.peticionEnviadaEn && <> · ya se lo pediste el {fecha(p.peticionEnviadaEn)}</>}
      </p>
      <label htmlFor="asunto-cliente">Asunto</label>
      <input id="asunto-cliente" name="asunto_cliente" defaultValue={m.asunto} />
      <label htmlFor="texto-cliente">Texto</label>
      <textarea id="texto-cliente" name="texto_cliente" defaultValue={m.texto} rows={12} />
      {tieneEmail && (
        <div className="botones">
          <BotonConfirmar accion={accionPedirDatos} pregunta={`¿Enviar este email a ${para}?`}>
            {p.peticionEnviadaEn ? "Volver a enviar al cliente" : "Enviar al cliente"}
          </BotonConfirmar>
          <Cargando />
        </div>
      )}
    </form>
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
