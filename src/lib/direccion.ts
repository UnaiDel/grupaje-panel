/** Saca la dirección de "Nombre <a@b.com>" o "a@b.com". */
export function direccion(de: string): string {
  const m = de.match(/<([^>]+)>/) ?? de.match(/[^\s<>"']+@[^\s<>"']+/);
  return (m ? (m[1] ?? m[0]) : de).trim().toLowerCase();
}
