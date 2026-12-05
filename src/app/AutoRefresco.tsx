"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/**
 * Recarga los datos del panel cada pocos segundos para que los pedidos nuevos
 * aparezcan solos. No recarga mientras escribes en un campo ni con la pestaña oculta.
 */
export function AutoRefresco({ segundos = 20 }: { segundos?: number }) {
  const router = useRouter();
  useEffect(() => {
    const id = setInterval(() => {
      if (document.hidden) return;
      const activo = document.activeElement?.tagName;
      if (activo === "INPUT" || activo === "TEXTAREA" || activo === "SELECT") return;
      router.refresh();
    }, segundos * 1000);
    const alVolver = () => !document.hidden && router.refresh();
    document.addEventListener("visibilitychange", alVolver);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", alVolver);
    };
  }, [router, segundos]);
  return null;
}
