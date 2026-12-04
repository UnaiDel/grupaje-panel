import { describe, expect, it } from "vitest";
import { direccion, filtrarEmail } from "../src/lib/filtro";

const sin = { conocidos: [], bloqueados: [] };
const pedido = {
  de: "Logística Pérez <pedidos@perez.es>",
  asunto: "Carga para el jueves",
  texto: "Hola, 2 palés de 120x80x150, 400 kg cada uno. Recogida en Vitoria el jueves de 8 a 12, entrega en Zaragoza el viernes.",
};

describe("filtrarEmail", () => {
  it("deja pasar un pedido normal", () => {
    expect(filtrarEmail(pedido, sin).pasa).toBe(true);
  });
  it("deja pasar un pedido escueto", () => {
    expect(filtrarEmail({ de: "a@b.com", asunto: "", texto: "Mañana recoger 3 palets en Irun para Burgos" }, sin).pasa).toBe(true);
  });
  it("descarta publicidad con enlace de baja", () => {
    const r = filtrarEmail({ de: "ofertas@tienda.com", asunto: "Black Friday", texto: "Envío gratis en todo. Si no quieres recibir más, darse de baja aquí." }, sin);
    expect(r.pasa).toBe(false);
  });
  it("descarta direcciones no-reply", () => {
    expect(filtrarEmail({ ...pedido, de: "no-reply@banco.com" }, sin).pasa).toBe(false);
  });
  it("descarta respuestas automáticas", () => {
    expect(filtrarEmail({ ...pedido, asunto: "Respuesta automática: Carga" }, sin).pasa).toBe(false);
  });
  it("descarta emails que no hablan de transporte", () => {
    const r = filtrarEmail({ de: "amigo@gmail.com", asunto: "Cena", texto: "¿Quedamos el sábado para cenar?" }, sin);
    expect(r.pasa).toBe(false);
    expect(r.motivo).toMatch(/no parece un pedido/i);
  });
  it("un remitente conocido siempre pasa", () => {
    const r = filtrarEmail({ de: "Juan <juan@perez.es>", asunto: "", texto: "Te llamo luego" }, { conocidos: ["perez.es"], bloqueados: [] });
    expect(r.pasa).toBe(true);
  });
  it("un remitente bloqueado siempre se descarta", () => {
    expect(filtrarEmail(pedido, { conocidos: [], bloqueados: ["pedidos@perez.es"] }).pasa).toBe(false);
  });
  it("saca la dirección del remitente", () => {
    expect(direccion("Ana <Ana@X.com>")).toBe("ana@x.com");
    expect(direccion("ana@x.com")).toBe("ana@x.com");
  });
});

describe("acentos", () => {
  it("reconoce 'palé' al final de palabra", () => {
    expect(filtrarEmail({ de: "a@b.com", asunto: "", texto: "Un palé, recogida mañana" }, sin).pasa).toBe(true);
  });
});

describe("pedidos escuetos", () => {
  it("deja pasar un paquete con medidas y ruta", () => {
    const r = filtrarEmail({ de: "a@b.com", asunto: "Para que te urgente", texto: "Paquete 3 × 3 × 4 de Donosti a Sevilla" }, sin);
    expect(r.pasa).toBe(true);
  });
  it("una frase cualquiera con 'de X a Y' no basta", () => {
    expect(filtrarEmail({ de: "a@b.com", asunto: "Viaje", texto: "Volvemos de Madrid a Bilbao el domingo" }, sin).pasa).toBe(false);
  });
  it("deja pasar 'Paquete urgente Donosti, Murcia salida de 3:00 a 4:00 llegada ocho'", () => {
    expect(filtrarEmail({ de: "cliente@empresa.es", asunto: "Urgente 2", texto: "Paquete urgente Donosti, Murcia salida de 3:00 a 4:00 llegada ocho" }, sin).pasa).toBe(true);
  });
});
