"use client";

/** Botón de envío que pide confirmación antes de mandar el formulario. */
export function BotonConfirmar({
  accion,
  pregunta,
  children,
  clase = "boton boton-primario",
  modo = "enviar",
}: {
  accion: (f: FormData) => void;
  pregunta: string;
  children: React.ReactNode;
  clase?: string;
  modo?: string;
}) {
  return (
    <button
      type="submit"
      data-modo={modo}
      formAction={accion}
      className={clase}
      onClick={(e) => {
        if (!window.confirm(pregunta)) e.preventDefault();
      }}
    >
      {children}
    </button>
  );
}
