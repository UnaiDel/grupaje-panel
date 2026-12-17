import Link from "next/link";
import { notFound } from "next/navigation";
import { BotonConfirmar } from "../../BotonConfirmar";
import { Imprimir } from "../Imprimir";
import { accionBorrarBorrador, accionCobrada, accionEmitir, accionGuardarBorrador, accionRectificar } from "../acciones";
import { almacenFacturas } from "@/lib/facturas/almacen";
import { euros, importeLinea } from "@/lib/facturas/calculo";
import { emisor } from "@/lib/facturas/emisor";
import type { Factura } from "@/lib/facturas/tipos";

export const dynamic = "force-dynamic";

const fechaLarga = (iso: string) => {
  const [a, m, d] = iso.split("-");
  return `${d}/${m}/${a}`;
};

export default async function PaginaFactura({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ msg?: string; err?: string }>;
}) {
  const { id } = await params;
  const q = await searchParams;
  const f = await almacenFacturas().obtener(id);
  if (!f) notFound();

  return (
    <main className="contenedor facturas">
      <div className="barra no-imprimir">
        <Link href="/facturas">← Facturas</Link>
        {f.pedidoId && <Link href={`/?id=${f.pedidoId}`}>Ver pedido {f.pedidoId}</Link>}
      </div>
      {q.msg && <p className="aviso aviso-ok no-imprimir" role="status">{q.msg}</p>}
      {q.err && <p className="aviso aviso-error no-imprimir" role="alert">{q.err}</p>}
      {f.estado === "borrador" ? <Borrador f={f} /> : <Emitida f={f} />}
    </main>
  );
}

function Borrador({ f }: { f: Factura }) {
  const rect = f.serie === "R";
  // Siempre dos filas vacías para añadir líneas; las que se dejan vacías no se guardan.
  const filas = [...f.lineas, { concepto: "", cantidad: 1, precio: 0 }, { concepto: "", cantidad: 1, precio: 0 }];
  return (
    <form className="tarjeta orden" action={accionGuardarBorrador}>
      <input type="hidden" name="id" value={f.id} />
      <h1>{rect ? `Borrador de rectificativa de ${f.rectificaA}` : "Borrador de factura"}</h1>
      <p className="tenue">
        Al emitirla recibe el siguiente número de la serie {f.serie} y la fecha de hoy. Después ya no se puede cambiar: los errores se corrigen con una factura rectificativa.
      </p>

      {rect && (
        <>
          <label htmlFor="motivo">Motivo de la rectificación</label>
          <input id="motivo" name="motivo" defaultValue={f.motivoRectificacion ?? ""} placeholder="p. ej. precio mal puesto, devolución, anulación de la factura" />
        </>
      )}

      <h2 style={{ marginTop: 12 }}>Cliente</h2>
      <div className="dos-columnas">
        <div className="campo">
          <label htmlFor="nombre">Nombre o razón social</label>
          <input id="nombre" name="nombre" defaultValue={f.destinatario.nombre} />
        </div>
        <div className="campo">
          <label htmlFor="nif">NIF / CIF</label>
          <input id="nif" name="nif" defaultValue={f.destinatario.nif} />
        </div>
        <div className="campo">
          <label htmlFor="direccion">Dirección fiscal</label>
          <input id="direccion" name="direccion" defaultValue={f.destinatario.direccion} />
        </div>
        <div className="campo">
          <label htmlFor="email">Email</label>
          <input id="email" name="email" defaultValue={f.destinatario.email} />
        </div>
      </div>

      <h2 style={{ marginTop: 12 }}>Líneas</h2>
      <div className="tabla-caja">
        <table>
          <thead>
            <tr><th style={{ width: "60%" }}>Concepto</th><th>Cantidad</th><th>Precio sin IVA (€)</th><th>Importe</th></tr>
          </thead>
          <tbody>
            {filas.map((l, i) => (
              <tr key={i}>
                <td><input name="concepto" aria-label={`Concepto línea ${i + 1}`} defaultValue={l.concepto} placeholder={i >= f.lineas.length ? "Añadir línea…" : ""} /></td>
                <td><input name="cantidad" aria-label={`Cantidad línea ${i + 1}`} inputMode="decimal" defaultValue={String(l.cantidad).replace(".", ",")} /></td>
                <td><input name="precio" aria-label={`Precio línea ${i + 1}`} inputMode="decimal" defaultValue={String(l.precio).replace(".", ",")} /></td>
                <td>{i < f.lineas.length ? euros(importeLinea(l)) : ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="dos-columnas">
        <div className="campo">
          <label htmlFor="tipo_iva">IVA %</label>
          <input id="tipo_iva" name="tipo_iva" inputMode="decimal" defaultValue={String(f.tipoIva).replace(".", ",")} />
        </div>
        <div className="campo">
          <label htmlFor="tipo_retencion">Retención IRPF % (0 si no aplica)</label>
          <input id="tipo_retencion" name="tipo_retencion" inputMode="decimal" defaultValue={String(f.tipoRetencion).replace(".", ",")} />
        </div>
        <div className="campo">
          <label htmlFor="fecha_operacion">Fecha del transporte (si no es la de hoy)</label>
          <input id="fecha_operacion" name="fecha_operacion" type="date" defaultValue={f.fechaOperacion ?? ""} />
        </div>
      </div>

      <label htmlFor="notas">Notas en la factura (forma de pago, etc.)</label>
      <textarea id="notas" name="notas" rows={3} defaultValue={f.notas} />

      <Totales f={f} />
      <p className="tenue">Los totales se recalculan al guardar.</p>

      <div className="botones">
        <BotonConfirmar accion={accionEmitir} pregunta="¿Emitir la factura? Recibe número y fecha de hoy y ya no se podrá cambiar." modo="guardar">
          Emitir factura
        </BotonConfirmar>
        <button type="submit" className="boton boton-secundario">Guardar borrador</button>
        <BotonConfirmar accion={accionBorrarBorrador} pregunta="¿Borrar este borrador?" clase="boton boton-peligro" modo="borrar">
          Borrar borrador
        </BotonConfirmar>
      </div>
    </form>
  );
}

function Totales({ f }: { f: Factura }) {
  return (
    <table className="totales">
      <tbody>
        <tr><td>Base imponible</td><td>{euros(f.base)}</td></tr>
        <tr><td>IVA {String(f.tipoIva).replace(".", ",")} %</td><td>{euros(f.cuotaIva)}</td></tr>
        {f.retencion !== 0 && <tr><td>Retención IRPF {String(f.tipoRetencion).replace(".", ",")} %</td><td>−{euros(f.retencion)}</td></tr>}
        <tr className="total"><td>Total</td><td>{euros(f.total)}</td></tr>
      </tbody>
    </table>
  );
}

function Emitida({ f }: { f: Factura }) {
  const e = emisor();
  return (
    <>
      <div className="barra no-imprimir">
        <Imprimir />
        <form action={accionCobrada}>
          <input type="hidden" name="id" value={f.id} />
          <input type="hidden" name="cobrada" value={f.cobradaEn ? "no" : "si"} />
          <button type="submit" className="boton boton-secundario">{f.cobradaEn ? `Cobrada el ${fechaLarga(f.cobradaEn)} · desmarcar` : "Marcar como cobrada"}</button>
        </form>
        {f.serie !== "R" && (
          <form>
            <input type="hidden" name="id" value={f.id} />
            <BotonConfirmar accion={accionRectificar} pregunta="¿Crear una factura rectificativa para corregir esta? Se abre como borrador." clase="boton boton-secundario" modo="guardar">
              Corregir (rectificativa)
            </BotonConfirmar>
          </form>
        )}
      </div>

      <article className="tarjeta hoja">
        <div className="hoja-cabecera">
          <div>
            <div className="hoja-emisor">{e.nombre}</div>
            <div>NIF {e.nif}</div>
            <div>{e.direccion}</div>
            {e.email && <div>{e.email}</div>}
          </div>
          <div className="hoja-numero">
            <div className="etiqueta">{f.serie === "R" ? "Factura rectificativa" : "Factura"}</div>
            <div className="hoja-n">{f.numero}</div>
            <div>Fecha: {fechaLarga(f.fecha!)}</div>
            {f.fechaOperacion && f.fechaOperacion !== f.fecha && <div>Fecha del servicio: {fechaLarga(f.fechaOperacion)}</div>}
          </div>
        </div>

        <div className="hoja-cliente">
          <div className="etiqueta">Cliente</div>
          <div><b>{f.destinatario.nombre}</b></div>
          <div>NIF {f.destinatario.nif}</div>
          <div>{f.destinatario.direccion}</div>
        </div>

        {f.rectificaA && (
          <p>
            Rectifica la factura <b>{f.rectificaA}</b>. Motivo: {f.motivoRectificacion}
          </p>
        )}

        <table>
          <thead>
            <tr><th>Concepto</th><th>Cantidad</th><th>Precio</th><th>Importe</th></tr>
          </thead>
          <tbody>
            {f.lineas.map((l, i) => (
              <tr key={i}>
                <td>{l.concepto}</td>
                <td>{String(l.cantidad).replace(".", ",")}</td>
                <td>{euros(l.precio)}</td>
                <td>{euros(importeLinea(l))}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <Totales f={f} />
        {f.notas && <p className="hoja-notas">{f.notas}</p>}
        {e.iban && <p>Pago por transferencia a {e.iban}</p>}
      </article>
    </>
  );
}
