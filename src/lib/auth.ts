export const COOKIE_SESION = "sesion_grupaje";

/** Huella de la contraseña que se guarda en la cookie (funciona en Edge y Node). */
export async function huella(password: string): Promise<string> {
  const datos = new TextEncoder().encode(`grupaje-panel:${password}`);
  const hash = await crypto.subtle.digest("SHA-256", datos);
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, "0")).join("");
}

export function iguales(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
