import { describe, expect, it } from "vitest";
import { bloquesParaClaude, leeLaIA, normalizarAdjuntos, tamanoLegible, type AdjuntoConDatos } from "../src/lib/adjuntos";
import { contenidoParaClaude } from "../src/lib/extraer";
import { AlmacenMemoria } from "../src/lib/store/memoria";

const pdf = Buffer.from("%PDF-1.4 pedido").toString("base64");

const adj = (o: Partial<AdjuntoConDatos>): AdjuntoConDatos => ({
  id: "a",
  pedidoId: "P-1",
  nombre: "x",
  tipo: "application/pdf",
  tamano: 10,
  guardado: true,
  datos: pdf,
  ...o,
});

describe("normalizarAdjuntos", () => {
  it("acepta el formato del script de Gmail", () => {
    const [a] = normalizarAdjuntos([{ nombre: "orden.pdf", tipo: "Application/PDF; name=orden.pdf", tamano: 15, datos: pdf }]);
    expect(a).toEqual({ nombre: "orden.pdf", tipo: "application/pdf", tamano: 15, datos: pdf });
  });

  it("guarda sin datos el adjunto que no cabía y descarta base64 roto", () => {
    const r = normalizarAdjuntos([
      { nombre: "grande.pdf", tipo: "application/pdf", tamano: 9_000_000, datos: null },
      { nombre: "roto.png", tipo: "image/png", datos: "esto no es base64!" },
    ]);
    expect(r.map((a) => a.datos)).toEqual([null, null]);
    expect(r[0].tamano).toBe(9_000_000);
  });

  it("calcula el tamaño si no viene y quita el prefijo data:", () => {
    const [a] = normalizarAdjuntos([{ name: "f.jpg", contentType: "image/jpeg", content: `data:image/jpeg;base64,${pdf}` }]);
    expect(a.datos).toBe(pdf);
    expect(a.tamano).toBeGreaterThan(0);
    expect(a.nombre).toBe("f.jpg");
  });

  it("ignora lo que no es una lista", () => {
    expect(normalizarAdjuntos(undefined)).toEqual([]);
    expect(normalizarAdjuntos("x")).toEqual([]);
  });
});

describe("lo que lee Claude", () => {
  it("lee PDF e imágenes, no Excel ni Word", () => {
    expect(leeLaIA("application/pdf")).toBe(true);
    expect(leeLaIA("image/jpeg")).toBe(true);
    expect(leeLaIA("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")).toBe(false);
  });

  it("manda PDF como documento e imágenes como imagen, y salta lo que no tiene datos", () => {
    const b = bloquesParaClaude([
      adj({ nombre: "orden.pdf" }),
      adj({ nombre: "foto.png", tipo: "image/png" }),
      adj({ nombre: "grande.pdf", datos: null, guardado: false }),
      adj({ nombre: "tarifa.xlsx", tipo: "application/vnd.ms-excel" }),
    ]);
    expect(b.map((x) => x.type)).toEqual(["document", "image"]);
  });

  it("el texto del email dice qué adjuntos hay y cuáles no puede ver", () => {
    const c = contenidoParaClaude({ de: "a@b.c", asunto: "Carga", texto: "Te adjunto la orden" }, [
      adj({ nombre: "orden.pdf" }),
      adj({ nombre: "tarifa.xlsx", tipo: "application/vnd.ms-excel" }),
    ]);
    expect(c.map((b) => b.type)).toEqual(["document", "text"]);
    const texto = (c[1] as { text: string }).text;
    expect(texto).toContain("Adjuntos: orden.pdf, tarifa.xlsx.");
    expect(texto).toContain("No puedes ver: tarifa.xlsx.");
  });

  it("sin adjuntos manda solo el texto", () => {
    const c = contenidoParaClaude({ de: "a@b.c", asunto: "Carga", texto: "1 palé" }, []);
    expect(c).toHaveLength(1);
    expect((c[0] as { text: string }).text).not.toContain("Adjuntos");
  });
});

describe("almacén en memoria", () => {
  it("guarda los adjuntos del pedido y los borra con él", async () => {
    const db = new AlmacenMemoria();
    await db.guardarAdjuntos("P-0001", normalizarAdjuntos([{ nombre: "orden.pdf", tipo: "application/pdf", datos: pdf }, { nombre: "g.pdf", tipo: "application/pdf", tamano: 5, datos: null }]));
    const lista = await db.adjuntos("P-0001");
    expect(lista.map((a) => [a.nombre, a.guardado])).toEqual([["orden.pdf", true], ["g.pdf", false]]);
    expect("datos" in lista[0]).toBe(false);
    expect((await db.adjunto(lista[0].id))?.datos).toBe(pdf);
    await db.borrar("P-0001");
    expect(await db.adjuntos("P-0001")).toEqual([]);
  });
});

it("tamanoLegible", () => {
  expect(tamanoLegible(500)).toBe("500 B");
  expect(tamanoLegible(2048)).toBe("2 KB");
  expect(tamanoLegible(3.5 * 1024 * 1024)).toBe("3,5 MB");
});
