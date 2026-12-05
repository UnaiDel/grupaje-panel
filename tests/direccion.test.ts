import { describe, expect, it } from "vitest";
import { direccion } from "../src/lib/direccion";

describe("direccion", () => {
  it("saca la dirección del remitente", () => {
    expect(direccion("Ana <Ana@X.com>")).toBe("ana@x.com");
    expect(direccion("ana@x.com")).toBe("ana@x.com");
  });
});
