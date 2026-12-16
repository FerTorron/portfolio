import { useEffect, useRef, useState } from 'react';
import { useStore } from 'zustand';
import type { GameStore } from '@/game/state/store';
import { UBICACIONES } from '@/lib/ubicaciones';
import { countRender } from './render-count';

interface Props {
  store: GameStore;
}

/**
 * Barra de Respeto arriba a la derecha: un segmento por lugar visitado. Es progreso de
 * exploración; el CV no depende de ella, se consigue en el Obelisco.
 */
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

  let mensaje = `Explorá los ${total} lugares. El CV está en el Obelisco`;
  if (completo) mensaje = '¡Respeto total! Recorriste toda la ciudad';
  else if (sumo) mensaje = '+1 de respeto';

  return (
    <div className="pointer-events-auto w-40 border-2 border-night bg-cream p-2 text-night shadow-[4px_4px_0_var(--night)] sm:w-64 sm:p-3 bajo:w-40! bajo:p-1.5!">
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
      <p aria-live="polite" className="mt-2 font-mono text-xs leading-snug max-sm:sr-only bajo:sr-only">
        {mensaje}
      </p>
    </div>
  );
}
