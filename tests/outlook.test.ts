import { beforeEach, describe, expect, it, vi } from "vitest";
import { procesarAvisos, revisarBuzon } from "../src/lib/outlook";
import { almacen } from "../src/lib/store";

const mensajes: Record<string, unknown> = {
  m1: { id: "m1", subject: "Black Friday", from: { emailAddress: { name: "Tienda", address: "no-reply@tienda.com" } }, body: { content: "Ofertas. Darse de baja aquí" } },
  m2: { id: "m2", subject: "Carga", from: { emailAddress: { address: "pedidos@cliente.es" } }, body: { content: "2 palés 120x80x100, 300 kg. Recogida Vitoria lunes" } },
};

beforeEach(async () => {
  process.env.OUTLOOK_CLIENT_ID = "id";
  process.env.OUTLOOK_CLIENT_SECRET = "secreto";
  delete process.env.ANTHROPIC_API_KEY;
  await almacen().guardarAjuste("outlook", {
    refreshToken: "r1", cuenta: "unai@outlook.com", clientState: "cs", suscripcionId: "s1",
    suscripcionExpira: null, ultimaRevision: new Date().toISOString(),
  });
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    const u = String(url);
    const json = (b: unknown) => new Response(JSON.stringify(b), { status: 200 });
    if (u.includes("/oauth2/v2.0/token")) return json({ access_token: "a", refresh_token: "r2" });
    if (u.includes("/mailFolders/inbox/messages")) return json({ value: [{ id: "m1" }, { id: "m2" }] });
    const m = u.match(/\/me\/messages\/(\w+)/);
    if (m) return json(mensajes[m[1]]);
    return new Response("no", { status: 404 });
  }));
});

describe("Outlook", () => {
  it("revisa el buzón, filtra y no repite emails", async () => {
    const antes = (await almacen().listar()).length;
    expect(await revisarBuzon()).toBe(2);
    const nuevos = (await almacen().listar()).slice(0, 2);
    expect(nuevos.find((p) => p.emailAsunto === "Black Friday")?.estado).toBe("descartado");
    expect(nuevos.find((p) => p.emailAsunto === "Carga")?.estado).not.toBe("descartado");
    expect(nuevos.find((p) => p.emailAsunto === "Black Friday")?.emailDe).toBe("Tienda <no-reply@tienda.com>");
    expect(await revisarBuzon()).toBe(0);
    expect((await almacen().listar()).length).toBe(antes + 2);
    // guarda el refresh token nuevo que da Microsoft
    expect((await almacen().leerAjuste<{ refreshToken: string }>("outlook"))?.refreshToken).toBe("r2");
  });

  it("ignora avisos con un clientState que no es el nuestro", async () => {
    const antes = (await almacen().listar()).length;
    await procesarAvisos([{ clientState: "falso", resourceData: { id: "m9" } }]);
    expect((await almacen().listar()).length).toBe(antes);
    expect(fetch).not.toHaveBeenCalled();
  });
});
