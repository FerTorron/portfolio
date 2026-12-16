import { useEffect, useState } from 'react';
import { sinTeclado } from './TouchControls';
import { pedirHorizontal } from './MobileGate';

/** Vertical en un celular: el juego necesita el celular acostado. */
function enVertical() {
  return sinTeclado() && window.matchMedia('(orientation: portrait)').matches;
}

/**
 * Aviso de girar el teléfono: en el celular Vice Aires se juega apaisado. Tapa el juego
 * mientras el celular está parado y se va solo al acostarlo.
 */
export default function RotatePrompt() {
  const [vertical, setVertical] = useState(enVertical);
  useEffect(() => {
    const queries = ['(orientation: portrait)', '(pointer: coarse)'].map((q) => window.matchMedia(q));
    const onChange = () => setVertical(enVertical());
    for (const query of queries) query.addEventListener('change', onChange);
    window.addEventListener('resize', onChange);
    return () => {
      for (const query of queries) query.removeEventListener('change', onChange);
      window.removeEventListener('resize', onChange);
    };
  }, []);
  if (!vertical) return null;
  return (
    <div role="alertdialog" aria-labelledby="girar-titulo" className="sky-sunset fixed inset-0 z-40 grid place-content-center gap-6 p-8 text-center text-night">
      <svg viewBox="0 0 16 16" className="mx-auto size-24 animate-[girar-celu_2s_steps(4,end)_infinite] motion-reduce:animate-none" shapeRendering="crispEdges" aria-hidden="true">
        <rect x="5" y="1" width="6" height="14" fill="var(--night)" />
        <rect x="6" y="2" width="4" height="10" fill="var(--sky)" />
        <rect x="7" y="13" width="2" height="1" fill="var(--cream)" />
      </svg>
      <p id="girar-titulo" className="font-display text-4xl uppercase leading-none text-cream drop-shadow-[3px_3px_0_var(--night)]">
        Girá el teléfono
      </p>
      <p className="mx-auto max-w-xs text-sm">Vice Aires se juega con el celular acostado.</p>
      <div className="grid gap-3">
        <button
          type="button"
          onClick={() => void pedirHorizontal()}
          className="mx-auto border-2 border-night bg-cream px-4 py-2 font-display text-lg uppercase shadow-[3px_3px_0_var(--night)]"
        >
          Pantalla completa
        </button>
        <a href="/" className="font-mono text-sm underline underline-offset-4">
          Ir a la versión lectura
        </a>
      </div>
    </div>
  );
}
