"use client";

/** Abre el diálogo de imprimir del navegador; ahí se elige «Guardar como PDF». */
export function Imprimir() {
  return (
    <button type="button" className="boton boton-primario" onClick={() => window.print()}>
      Imprimir o guardar PDF
    </button>
  );
}
