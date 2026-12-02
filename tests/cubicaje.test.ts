import { describe, expect, it } from "vitest";
import { calcularCubicaje } from "@/lib/cubicaje";
import { avisosDe, datosQueFaltan, generarOrden } from "@/lib/orden";
import type { ConfigCubicaje, DatosPedido } from "@/lib/types";

const cfg: ConfigCubicaje = { largoCm: 120, anchoCm: 80, altoCm: 60, factorKgM3: 333 };

describe("calcularCubicaje", () => {
  it("un palé 120x80x60 es estándar y cobra por peso real", () => {
    const r = calcularCubicaje([{ cantidad: 1, largoCm: 120, anchoCm: 80, altoCm: 60, pesoKg: 180 }], cfg);
    expect(r.sobresale).toBe(false);
    expect(r.porCubicaje).toBe(false);
    expect(r.totalM3).toBeCloseTo(0.576, 3);
    expect(r.pesoTasableKg).toBe(180);
  });

  it("acepta la base girada (80x120)", () => {
    const r = calcularCubicaje([{ cantidad: 1, largoCm: 80, anchoCm: 120, altoCm: 50, pesoKg: 100 }], cfg);
    expect(r.sobresale).toBe(false);
  });

  it("2 palés 120x100x150 de 220 kg van por cubicaje", () => {
    const r = calcularCubicaje([{ cantidad: 2, largoCm: 120, anchoCm: 100, altoCm: 150, pesoKg: 220 }], cfg);
    expect(r.sobresale).toBe(true);
    expect(r.lineas[0].motivo).toEqual(["base 120×100", "alto 150 cm"]);
    expect(r.totalM3).toBeCloseTo(3.6, 5);
    expect(r.pesoRealKg).toBe(440);
    expect(r.pesoTasableKg).toBeCloseTo(1198.8, 1);
    expect(r.porCubicaje).toBe(true);
  });

  it("si sobresale pero pesa más que el volumen, cobra por peso real", () => {
    const r = calcularCubicaje([{ cantidad: 1, largoCm: 120, anchoCm: 80, altoCm: 70, pesoKg: 900 }], cfg);
    expect(r.sobresale).toBe(true);
    expect(r.porCubicaje).toBe(false);
    expect(r.pesoTasableKg).toBe(900);
  });

  it("solo aplica cubicaje a la línea que sobresale", () => {
    const r = calcularCubicaje(
      [
        { cantidad: 1, largoCm: 120, anchoCm: 80, altoCm: 60, pesoKg: 200 },
        { cantidad: 1, largoCm: 120, anchoCm: 80, altoCm: 120, pesoKg: 100 },
      ],
      cfg,
    );
    // 200 real + max(100, 1.152 m³ × 333 = 383.6)
    expect(r.pesoTasableKg).toBeCloseTo(583.6, 1);
  });

  it("sin peso, el total real queda sin calcular", () => {
    const r = calcularCubicaje([{ cantidad: 1, largoCm: 120, anchoCm: 80, altoCm: 60, pesoKg: null }], cfg);
    expect(r.pesoRealKg).toBeNull();
  });
});

const base: DatosPedido = {
  cliente: "Cliente A",
  recogida: { lugar: "Donostia (Gipuzkoa)", direccion: "Pol. Ind. 1", fecha: "lun 30/11", franja: "08:00-13:00", contacto: null },
  entrega: { lugar: "Málaga", direccion: "C/ Mar 2", fecha: "jue 03/12", franja: "09:00-14:00", contacto: "Ana 600000000" },
  palets: [{ cantidad: 2, largoCm: 120, anchoCm: 100, altoCm: 150, pesoKg: 220 }],
  observaciones: null,
};

describe("datosQueFaltan", () => {
  it("no falta nada en un pedido completo", () => {
    expect(datosQueFaltan(base)).toEqual([]);
  });

  it("detecta horario de entrega y peso sin indicar", () => {
    const d: DatosPedido = {
      ...base,
      entrega: { ...base.entrega, fecha: null, franja: null },
      palets: [{ ...base.palets[0], pesoKg: null }],
    };
    expect(datosQueFaltan(d)).toEqual(["fecha u horario de entrega", "peso del palé"]);
  });
});

describe("generarOrden", () => {
  it("redacta recogida, entrega y mercancía", () => {
    const o = generarOrden("P-0001", base, cfg, "Unai");
    expect(o.asunto).toBe("Recogida Donostia → Málaga · P-0001");
    expect(o.texto).toContain("RECOGIDA\nDonostia (Gipuzkoa) · Pol. Ind. 1\nlun 30/11 · 08:00-13:00");
    expect(o.texto).toContain("Contacto: Ana 600000000");
    expect(o.texto).toContain("2 palé(s) de 120x100x150 cm, 220 kg/palé (fuera de medida)");
    expect(o.texto).toContain("Total: 2 palé(s) · 440 kg · 3,60 m³");
    expect(o.texto.endsWith("Ref.: P-0001\nGracias,\nUnai")).toBe(true);
  });
});

describe("avisos internos", () => {
  it("no aparecen en la orden para la colaboradora", () => {
    const d: DatosPedido = {
      ...base,
      observaciones: "Cita previa con el almacén",
      avisos: ["El asunto dice 'Austria Ceuta' pero el cuerpo dice 'Málaga'; confirmar destino."],
    };
    const o = generarOrden("P-0002", d, cfg, "Unai");
    expect(o.texto).toContain("OBSERVACIONES\nCita previa con el almacén");
    expect(o.texto).not.toContain("Austria");
    expect(o.texto).not.toContain("confirmar destino");
  });

  it("avisosDe ignora vacíos y pedidos antiguos sin avisos", () => {
    expect(avisosDe(base)).toEqual([]);
    expect(avisosDe(null)).toEqual([]);
    expect(avisosDe({ ...base, avisos: ["  ", "Revisar fecha"] })).toEqual(["Revisar fecha"]);
  });
});
