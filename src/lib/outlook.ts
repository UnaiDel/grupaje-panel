import { crearDesdeEmail } from "./pedidos";
import { almacen } from "./store";

/**
 * Conexión con un buzón de Outlook (personal o Microsoft 365) por Microsoft Graph.
 *
 * - Unai pulsa "Conectar Outlook" e inicia sesión una vez (solo permiso de LEER correo).
 * - Microsoft avisa a /api/outlook/aviso en cuanto entra un email (suscripción de Graph).
 * - Cada día el cron renueva la suscripción y revisa por si se perdió algún aviso.
 * - Cada email pasa el filtro de spam y, si lo pasa, Claude lo lee. Nunca se envía nada.
 */

const GRAPH = "https://graph.microsoft.com/v1.0";
const PERMISOS = "offline_access User.Read Mail.Read";
const CLAVE = "outlook";

export type EstadoOutlook = {
  refreshToken: string;
  cuenta: string;
  clientState: string;
  suscripcionId: string | null;
  suscripcionExpira: string | null;
  ultimaRevision: string;
};

export function outlookConfigurado(): boolean {
  return Boolean(process.env.OUTLOOK_CLIENT_ID && process.env.OUTLOOK_CLIENT_SECRET);
}

function tenant() {
  return process.env.OUTLOOK_TENANT || "common";
}

/** Dirección pública de la web (para las URLs que se registran en Microsoft). */
export function urlBase(origenPeticion?: string): string {
  return (process.env.PUBLIC_URL || origenPeticion || "").replace(/\/$/, "");
}

export function urlRedireccion(base: string) {
  return `${base}/api/outlook/callback`;
}

export function urlAutorizacion(state: string, base: string): string {
  const q = new URLSearchParams({
    client_id: process.env.OUTLOOK_CLIENT_ID!,
    response_type: "code",
    redirect_uri: urlRedireccion(base),
    response_mode: "query",
    scope: PERMISOS,
    state,
    prompt: "select_account",
  });
  return `https://login.microsoftonline.com/${tenant()}/oauth2/v2.0/authorize?${q}`;
}

async function pedirToken(params: Record<string, string>) {
  const r = await fetch(`https://login.microsoftonline.com/${tenant()}/oauth2/v2.0/token`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.OUTLOOK_CLIENT_ID!,
      client_secret: process.env.OUTLOOK_CLIENT_SECRET!,
      scope: PERMISOS,
      ...params,
    }),
  });
  const j = (await r.json()) as { access_token?: string; refresh_token?: string; error_description?: string };
  if (!r.ok || !j.access_token) throw new Error(`Microsoft no ha dado acceso: ${j.error_description ?? r.status}`);
  return { accessToken: j.access_token, refreshToken: j.refresh_token };
}

async function graph<T>(token: string, ruta: string, init: RequestInit = {}): Promise<T> {
  const r = await fetch(ruta.startsWith("http") ? ruta : `${GRAPH}${ruta}`, {
    ...init,
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
      prefer: 'outlook.body-content-type="text"',
      ...(init.headers ?? {}),
    },
  });
  if (!r.ok) throw new Error(`Graph ${r.status}: ${(await r.text()).slice(0, 300)}`);
  return (r.status === 204 ? null : await r.json()) as T;
}

export async function leerEstado(): Promise<EstadoOutlook | null> {
  return almacen().leerAjuste<EstadoOutlook>(CLAVE);
}

async function guardarEstado(e: EstadoOutlook) {
  await almacen().guardarAjuste(CLAVE, e);
}

/** Token de acceso válido. Microsoft cambia el refresh token a veces: se guarda el nuevo. */
async function tokenAcceso(e: EstadoOutlook): Promise<string> {
  const t = await pedirToken({ grant_type: "refresh_token", refresh_token: e.refreshToken });
  if (t.refreshToken && t.refreshToken !== e.refreshToken) {
    e.refreshToken = t.refreshToken;
    await guardarEstado(e);
  }
  return t.accessToken;
}

/** Tras iniciar sesión en Microsoft: guarda la conexión y pide los avisos de emails nuevos. */
export async function completarConexion(code: string, base: string): Promise<string> {
  const t = await pedirToken({ grant_type: "authorization_code", code, redirect_uri: urlRedireccion(base) });
  if (!t.refreshToken) throw new Error("Microsoft no ha devuelto acceso permanente (falta offline_access).");
  const yo = await graph<{ mail?: string; userPrincipalName?: string }>(t.accessToken, "/me?$select=mail,userPrincipalName");
  const anterior = await leerEstado();
  const e: EstadoOutlook = {
    refreshToken: t.refreshToken,
    cuenta: yo.mail || yo.userPrincipalName || "Outlook",
    clientState: crypto.randomUUID(),
    suscripcionId: null,
    suscripcionExpira: null,
    // Al conectar por primera vez no se importa el correo antiguo: solo lo que llegue desde ahora.
    ultimaRevision: anterior?.ultimaRevision ?? new Date().toISOString(),
  };
  await guardarEstado(e);
  await asegurarSuscripcion(e, base, t.accessToken);
  return e.cuenta;
}

export async function desconectar() {
  const e = await leerEstado();
  if (e?.suscripcionId) {
    try {
      await graph(await tokenAcceso(e), `/subscriptions/${e.suscripcionId}`, { method: "DELETE" });
    } catch (err) {
      console.error("outlook desconectar", err);
    }
  }
  await almacen().guardarAjuste(CLAVE, null);
}

/** Crea o renueva la suscripción (Microsoft la caduca en unos días; el cron diario la renueva). */
export async function asegurarSuscripcion(e: EstadoOutlook, base: string, token?: string) {
  const tk = token ?? (await tokenAcceso(e));
  const expira = new Date(Date.now() + 3 * 24 * 3600_000).toISOString();
  if (e.suscripcionId) {
    try {
      await graph(tk, `/subscriptions/${e.suscripcionId}`, {
        method: "PATCH",
        body: JSON.stringify({ expirationDateTime: expira }),
      });
      e.suscripcionExpira = expira;
      await guardarEstado(e);
      return;
    } catch (err) {
      console.error("outlook renovar suscripción, se crea otra", err);
    }
  }
  if (!base.startsWith("https://")) {
    console.warn("outlook: sin URL https pública, no se piden avisos (solo revisión manual)");
    return;
  }
  const s = await graph<{ id: string; expirationDateTime: string }>(tk, "/subscriptions", {
    method: "POST",
    body: JSON.stringify({
      changeType: "created",
      notificationUrl: `${base}/api/outlook/aviso`,
      resource: "me/mailFolders('Inbox')/messages",
      expirationDateTime: expira,
      clientState: e.clientState,
    }),
  });
  e.suscripcionId = s.id;
  e.suscripcionExpira = s.expirationDateTime;
  await guardarEstado(e);
}

type Mensaje = {
  id: string;
  subject?: string;
  receivedDateTime?: string;
  from?: { emailAddress?: { name?: string; address?: string } };
  body?: { content?: string };
};

/** Crea el pedido de un email del buzón (con filtro). No hace nada si ya se procesó. */
async function procesarMensaje(token: string, id: string): Promise<boolean> {
  const m = await graph<Mensaje>(token, `/me/messages/${encodeURIComponent(id)}?$select=id,subject,from,body,receivedDateTime`);
  if (!(await almacen().marcarProcesado(`outlook:${id}`))) return false;
  const f = m.from?.emailAddress;
  const de = f?.address ? (f.name && f.name !== f.address ? `${f.name} <${f.address}>` : f.address) : "";
  const texto = (m.body?.content ?? "").trim().slice(0, 20_000);
  await crearDesdeEmail({ de, asunto: m.subject ?? "", texto: texto || "(email sin texto)" }, { filtrar: true });
  return true;
}

/** Lo que llega de Microsoft a /api/outlook/aviso. */
export async function procesarAvisos(avisos: { clientState?: string; resourceData?: { id?: string } }[]) {
  const e = await leerEstado();
  if (!e) return;
  const validos = avisos.filter((a) => a.clientState === e.clientState && a.resourceData?.id);
  if (validos.length === 0) return;
  const token = await tokenAcceso(e);
  for (const a of validos) {
    try {
      await procesarMensaje(token, a.resourceData!.id!);
    } catch (err) {
      console.error("outlook aviso", err);
    }
  }
}

/**
 * Revisa la bandeja de entrada desde la última revisión (red de seguridad por si
 * se perdió algún aviso). Devuelve cuántos emails nuevos ha metido en el panel.
 */
export async function revisarBuzon(): Promise<number> {
  const e = await leerEstado();
  if (!e) return 0;
  const token = await tokenAcceso(e);
  const desde = new Date(new Date(e.ultimaRevision).getTime() - 10 * 60_000).toISOString();
  const ahora = new Date().toISOString();
  const q = new URLSearchParams({
    $filter: `receivedDateTime ge ${desde}`,
    $orderby: "receivedDateTime asc",
    $select: "id",
    $top: "50",
  });
  const lista = await graph<{ value: { id: string }[] }>(token, `/me/mailFolders/inbox/messages?${q}`);
  let nuevos = 0;
  for (const m of lista.value) {
    try {
      if (await procesarMensaje(token, m.id)) nuevos++;
    } catch (err) {
      console.error("outlook revisar", err);
    }
  }
  await guardarEstado({ ...((await leerEstado()) ?? e), ultimaRevision: ahora });
  return nuevos;
}
