import { useEffect, useRef, useState } from 'react';
import { useStore } from 'zustand';
import type { GameStore } from '@/game/state/store';
import { CV_URL } from '@/lib/perfil';
import { UBICACIONES } from '@/lib/ubicaciones';
import { countRender } from './render-count';

interface Props {
  store: GameStore;
}

/** Barra de Respeto arriba a la derecha: un segmento por lugar visitado; al 100%, el CV. */
export default function RespectBar({ store }: Props) {
  countRender('respeto');
  const cantidad = useStore(store, (s) => s.visitadas.length);
  const total = UBICACIONES.length;
  const completo = cantidad >= total;
  const [sumo, setSumo] = useState(false);
  const previa = useRef(cantidad);

  useEffect(() => {
    const subio = cantidad > previa.current;
    previa.current = cantidad;
    if (!subio) {
      setSumo(false);
      return;
    }
    setSumo(true);
    const timer = setTimeout(() => setSumo(false), 1800);
    return () => clearTimeout(timer);
  }, [cantidad]);

  let mensaje = `Visitá los ${total} lugares para desbloquear el CV`;
  if (completo) mensaje = CV_URL ? '¡Respeto total! El CV es tuyo' : '¡Respeto total! CV desbloqueado';
  else if (sumo) mensaje = '+1 de respeto';

  return (
    <div className="pointer-events-auto absolute right-4 top-4 w-40 border-2 border-night bg-cream p-2 text-night shadow-[4px_4px_0_var(--night)] sm:w-64 sm:p-3">
      <div className="flex items-baseline justify-between gap-2">
        <span className="font-display text-xl uppercase leading-none">Respeto</span>
        <span className="font-mono text-xs">
          {cantidad}/{total}
        </span>
      </div>
      <div
        role="progressbar"
        aria-label="Respeto"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={cantidad}
        className={`mt-2 grid gap-1 ${sumo ? 'animate-pulse' : ''}`}
        style={{ gridTemplateColumns: `repeat(${total}, minmax(0, 1fr))` }}
      >
        {UBICACIONES.map((ubicacion, i) => (
          <span key={ubicacion} className={`h-3 border-2 border-night ${i < cantidad ? 'bg-pink' : 'bg-sand'}`} />
        ))}
      </div>
      <p aria-live="polite" className="mt-2 font-mono text-xs leading-snug max-sm:sr-only">
        {mensaje}
      </p>
      {completo && CV_URL && (
        <a
          href={CV_URL}
          // Un PDF propio se descarga; un link externo (Drive) se abre en otra pestaña.
          {...(/^https?:/.test(CV_URL) ? { target: '_blank', rel: 'noopener noreferrer' } : { download: '' })}
          className="mt-2 block border-2 border-night bg-amber px-3 py-1 text-center font-display text-lg uppercase shadow-[3px_3px_0_var(--night)]"
        >
          Descargar CV
        </a>
      )}
    </div>
  );
}
