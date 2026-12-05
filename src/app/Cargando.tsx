"use client";

import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";

const FRASES: Record<string, string[]> = {
  leer: [
    "Abriendo el email…",
    "Buscando dónde hay que recoger…",
    "Sacando la cinta métrica…",
    "¿Esto cabe en 120×80? Comprobando…",
    "Calculando el cubicaje…",
    "Redactando la orden para la colaboradora…",
    "Casi está, atando la carga…",
  ],
  enviar: [
    "Cargando los palés en el tráiler…",
    "Cerrando las puertas del camión…",
    "Arrancando motores…",
    "Saliendo a la autopista…",
  ],
  guardar: ["Apuntando los cambios…", "Guardando en la guantera…"],
  borrar: ["Borrando el email…", "Tirando el papel a la papelera…"],
};

/**
 * Se pone dentro de un <form>. Al enviarlo, tapa la pantalla con un camión
 * en marcha y frases que van cambiando, hasta que la página se actualiza.
 * El botón pulsado decide las frases con data-modo="leer|enviar|guardar".
 */
export function Cargando({ modo = "leer" }: { modo?: string }) {
  const marca = useRef<HTMLSpanElement>(null);
  const [activo, setActivo] = useState<string | null>(null);
  const [i, setI] = useState(0);
  const params = useSearchParams().toString();
  const frases = activo ? FRASES[activo] ?? FRASES.leer : FRASES.leer;
  const pending = activo !== null;

  // Se activa al enviar el formulario que lo contiene.
  useEffect(() => {
    const form = marca.current?.closest("form");
    if (!form) return;
    const alEnviar = (e: SubmitEvent) => {
      if (e.defaultPrevented) return;
      const boton = e.submitter as HTMLButtonElement | null;
      setActivo(boton?.dataset.modo ?? modo);
    };
    form.addEventListener("submit", alEnviar);
    return () => form.removeEventListener("submit", alEnviar);
  }, [modo]);

  // Se apaga cuando la página cambia de dirección (la acción ha terminado) o, por si acaso, al minuto.
  useEffect(() => setActivo(null), [params]);
  useEffect(() => {
    if (!pending) return;
    setI(0);
    const t = setInterval(() => setI((x) => (x + 1) % frases.length), 1800);
    const fin = setTimeout(() => setActivo(null), 60_000);
    return () => {
      clearInterval(t);
      clearTimeout(fin);
    };
  }, [pending, frases.length]);

  if (!pending) return <span ref={marca} hidden />;

  return (
    <div className="cargando" role="status" aria-live="polite">
      <span ref={marca} hidden />
      <div className="cargando-caja">
        <div className="escena" aria-hidden="true">
          <svg className="camion" viewBox="0 0 160 70" width="160" height="70">
            {/* Tráiler con tres palés */}
            <rect x="4" y="8" width="96" height="44" rx="4" fill="#2457c5" />
            <g className="pales">
              <rect x="12" y="20" width="22" height="24" rx="2" fill="#f4c27a" stroke="#93370d" strokeWidth="1.5" />
              <rect x="40" y="20" width="22" height="24" rx="2" fill="#f4c27a" stroke="#93370d" strokeWidth="1.5" />
              <rect x="68" y="14" width="24" height="30" rx="2" fill="#f9a654" stroke="#93370d" strokeWidth="1.5" />
            </g>
            {/* Cabina */}
            <path d="M104 22h24l14 14v16h-38z" fill="#16181d" />
            <path d="M110 27h16l9 9h-25z" fill="#c7d7fe" />
            {/* Ruedas */}
            <g className="ruedas">
              <circle cx="24" cy="56" r="8" fill="#16181d" /><circle cx="24" cy="56" r="3" fill="#dde0e6" />
              <circle cx="80" cy="56" r="8" fill="#16181d" /><circle cx="80" cy="56" r="3" fill="#dde0e6" />
              <circle cx="128" cy="56" r="8" fill="#16181d" /><circle cx="128" cy="56" r="3" fill="#dde0e6" />
            </g>
          </svg>
          <div className="humo"><span /><span /><span /></div>
          <div className="carretera" />
        </div>
        <p className="cargando-frase">{frases[i]}</p>
      </div>
    </div>
  );
}
