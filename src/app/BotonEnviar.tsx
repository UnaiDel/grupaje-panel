"use client";

import { useFormStatus } from "react-dom";

export function BotonEnviar({ accion }: { accion: (f: FormData) => void }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      data-modo="enviar"
      formAction={accion}
      className="boton boton-primario"
      disabled={pending}
      onClick={(e) => {
        // Con avisos sin marcar, el servidor rechaza el envío y lo explica: no hace falta preguntar.
        const casilla = e.currentTarget.form?.querySelector<HTMLInputElement>('input[name="avisos_revisados"]');
        if (casilla && !casilla.checked) return;
        const marcada = e.currentTarget.form?.querySelector<HTMLInputElement>('input[name="colaboradora"]:checked');
        const destino = marcada?.closest("label")?.textContent?.trim() || "la colaboradora";
        if (!window.confirm(`¿Enviar la orden a ${destino}?`)) e.preventDefault();
      }}
    >
      Aprobar y enviar
    </button>
  );
}
