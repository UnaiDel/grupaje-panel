import Link from "next/link";

/** Pestañas de arriba: Pedidos / Facturas. */
export function Navegacion({ activa }: { activa: "pedidos" | "facturas" }) {
  return (
    <nav aria-label="Secciones" className="pestanas no-imprimir">
      <Link href="/" className={activa === "pedidos" ? "pestana pestana-activa" : "pestana"} aria-current={activa === "pedidos" ? "page" : undefined}>
        Pedidos
      </Link>
      <Link href="/facturas" className={activa === "facturas" ? "pestana pestana-activa" : "pestana"} aria-current={activa === "facturas" ? "page" : undefined}>
        Facturas
      </Link>
    </nav>
  );
}
