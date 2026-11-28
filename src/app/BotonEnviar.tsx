"use client";

import { useFormStatus } from "react-dom";

export function BotonEnviar({ accion }: { accion: (f: FormData) => void }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      formAction={accion}
      className="boton boton-primario"
      disabled={pending}
      onClick={(e) => {
        const marcada = e.currentTarget.form?.querySelector<HTMLInputElement>('input[name="colaboradora"]:checked');
        const destino = marcada?.closest("label")?.textContent?.trim() || "la colaboradora";
        if (!window.confirm(`¿Enviar la orden a ${destino}?`)) e.preventDefault();
      }}
    >
      {pending ? "Enviando…" : "Aprobar y enviar"}
    </button>
  );
}
