"use client";

/** Botón de envío que pide confirmación antes de mandar el formulario. */
export function BotonConfirmar({
  accion,
  pregunta,
  children,
}: {
  accion: (f: FormData) => void;
  pregunta: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="submit"
      data-modo="enviar"
      formAction={accion}
      className="boton boton-primario"
      onClick={(e) => {
        if (!window.confirm(pregunta)) e.preventDefault();
      }}
    >
      {children}
    </button>
  );
}
