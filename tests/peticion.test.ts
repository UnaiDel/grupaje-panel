import { describe, expect, it } from "vitest";
import { datosQueFaltan, generarPeticionDatos } from "../src/lib/orden";
import type { DatosPedido } from "../src/lib/types";

const d: DatosPedido = {
  cliente: null,
  recogida: { lugar: "Vitoria-Gasteiz", direccion: null, fecha: "lunes", franja: null, contacto: null },
  entrega: { lugar: "Bilbao", direccion: null, fecha: null, franja: null, contacto: null },
  palets: [{ cantidad: 2, largoCm: 0, anchoCm: 0, altoCm: 0, pesoKg: null }],
  observaciones: null,
};

describe("generarPeticionDatos", () => {
  it("pide lo que falta y recuerda lo que ya sabemos", () => {
    const m = generarPeticionDatos(d, datosQueFaltan(d), "Urgente", "Unai");
    expect(m.asunto).toBe("Re: Urgente");
    expect(m.texto).toContain("- Medidas del palé");
    expect(m.texto).toContain("- Peso del palé");
    expect(m.texto).toContain("- Fecha u horario de entrega");
    expect(m.texto).toContain("Recogida: Vitoria-Gasteiz, lunes");
    expect(m.texto).toContain("2 palé(s)");
    expect(m.texto.endsWith("Unai")).toBe(true);
  });
  it("no duplica el Re:", () => {
    expect(generarPeticionDatos(d, ["palés"], "RE: carga", "U").asunto).toBe("RE: carga");
  });
  it("funciona sin datos", () => {
    expect(generarPeticionDatos(null, ["lugar de recogida"], "", "U").asunto).toBe("Re: Tu pedido de transporte");
  });
});
