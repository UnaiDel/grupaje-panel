import type { EmailEntrante } from "./construir";

/**
 * Filtro previo a Claude: decide si un email que entra por el buzón parece un
 * pedido de grupaje. Solo usa reglas (no gasta API). Si lo descarta, el email
 * se guarda igualmente en "Descartados" para poder rescatarlo desde el panel.
 */
export type ResultadoFiltro = { pasa: true; motivo: string } | { pasa: false; motivo: string };

export type ConfigFiltro = {
  /** Emails o dominios que siempre pasan (clientes habituales). */
  conocidos: string[];
  /** Emails o dominios que siempre se descartan. */
  bloqueados: string[];
};

function lista(v: string | undefined): string[] {
  return (v ?? "")
    .split(/[,;\s]+/)
    .map((s) => s.trim().toLowerCase().replace(/^@/, ""))
    .filter(Boolean);
}

export function configFiltro(): ConfigFiltro {
  return { conocidos: lista(process.env.REMITENTES_CONOCIDOS), bloqueados: lista(process.env.REMITENTES_BLOQUEADOS) };
}

/** Saca la dirección de "Nombre <a@b.com>" o "a@b.com". */
export function direccion(de: string): string {
  const m = de.match(/<([^>]+)>/) ?? de.match(/[^\s<>"']+@[^\s<>"']+/);
  return (m ? (m[1] ?? m[0]) : de).trim().toLowerCase();
}

function coincide(dir: string, reglas: string[]): string | null {
  const dominio = dir.split("@")[1] ?? "";
  for (const r of reglas) {
    if (r.includes("@") ? dir === r : dominio === r || dominio.endsWith(`.${r}`)) return r;
  }
  return null;
}

const AUTOMATICOS = /^(no-?reply|do-?not-?reply|mailer-daemon|postmaster|notifica(ciones|tions?)|newsletter|marketing|info-?noreply|bounce[s]?)[@+.-]/i;
const MASIVO = /(darse de baja|darte de baja|cancelar (la )?suscripci[oó]n|unsubscribe|ver (este email|en el navegador)|view (it )?in (your )?browser)/i;
const RESPUESTA_AUTO = /^(re:\s*)?(respuesta autom[aá]tica|fuera de la oficina|out of office|automatic reply|auto-?reply|undeliverable|delivery status notification|mail delivery failed|no se puede entregar)/i;

/** Pistas de pedido de grupaje. Cada una suma un punto. */
const PISTAS: { nombre: string; re: RegExp }[] = [
  { nombre: "palés o bultos", re: /\b(pal[eé]s?|palets?|pallets?|europal[eé]?s?|bultos?|paquetes?|cajas?|mercanc[ií]as?)/i },
  { nombre: "recogida", re: /\b(recog(ida|er|emos)|cargar|carga en|salida|sale|pick-?up)/i },
  { nombre: "entrega", re: /\b(entreg(a|ar|amos)|descarga(r)?|destino|llegada|llega|delivery)/i },
  { nombre: "horario", re: /\b\d{1,2}[:h]\d{2}\b/i },
  { nombre: "peso", re: /\d\s*(kg|kgs|kilos?)/i },
  { nombre: "medidas", re: /\d+(?:[.,]\d+)?\s*(?:m|cm)?\s*[x×*]\s*\d+(?:[.,]\d+)?/i },
  // "de Donosti a Sevilla", "desde Irun hasta Burgos"
  { nombre: "ruta", re: /\b(?:de|desde)\s+[A-ZÁÉÍÓÚÑ][\wáéíóúñ-]+(?:\s+[A-ZÁÉÍÓÚÑ][\wáéíóúñ-]+)?\s+(?:a|hasta|para)\s+[A-ZÁÉÍÓÚÑ]/ },
  { nombre: "transporte", re: /\b(grupaje|transporte|portes?|cami[oó]n|env[ií]o)/i },
];

export function filtrarEmail(email: EmailEntrante, cfg: ConfigFiltro = configFiltro()): ResultadoFiltro {
  const dir = direccion(email.de);
  const asunto = email.asunto.trim();
  const texto = `${asunto}\n${email.texto}`;

  const bloqueado = coincide(dir, cfg.bloqueados);
  if (bloqueado) return { pasa: false, motivo: `Remitente bloqueado (${bloqueado}).` };

  const conocido = coincide(dir, cfg.conocidos);
  if (conocido) return { pasa: true, motivo: `Remitente conocido (${conocido}).` };

  if (!email.texto.trim()) return { pasa: false, motivo: "El email está vacío." };
  if (AUTOMATICOS.test(dir)) return { pasa: false, motivo: "Lo envía una dirección automática (no-reply, avisos, boletines)." };
  if (RESPUESTA_AUTO.test(asunto)) return { pasa: false, motivo: "Es una respuesta automática o un aviso de entrega fallida." };

  const pistas = PISTAS.filter((p) => p.re.test(texto)).map((p) => p.nombre);
  if (MASIVO.test(texto) && pistas.length < 3) {
    return { pasa: false, motivo: "Parece publicidad o un boletín (tiene enlace para darse de baja)." };
  }
  if (pistas.length < 2) {
    return {
      pasa: false,
      motivo: pistas.length
        ? `No parece un pedido: solo habla de ${pistas[0]}.`
        : "No parece un pedido: no habla de palés, recogida, entrega, horario, peso, medidas ni ruta.",
    };
  }
  return { pasa: true, motivo: `Parece un pedido (${pistas.join(", ")}).` };
}
