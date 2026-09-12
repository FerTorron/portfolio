import { useEffect, useRef, useState } from 'react';
import { useStore } from 'zustand';
import type { GameStore } from '@/game/state/store';
import type { ContenidoData } from '@/lib/contenido';
import { SEGUNDOS_POR_LUGAR, ordenRecorrido } from './tour';

interface Props {
  store: GameStore;
  contenido: ContenidoData;
}

const boton = 'border-2 border-night bg-cream px-2 py-1 font-mono text-xs text-night shadow-[2px_2px_0_var(--night)] aria-pressed:bg-pink aria-pressed:text-cream';

/**
 * Recorrido rápido: el jugador aparece en cada lugar y esta tarjeta cuenta qué es. Pasa
 * solo al siguiente cada SEGUNDOS_POR_LUGAR, salvo en pausa o con la ficha abierta.
 */
export default function TourCard({ store, contenido }: Props) {
  const paso = useStore(store, (s) => s.recorrido);
  const fichaAbierta = useStore(store, (s) => s.zonaAbierta !== null);
  const [pausa, setPausa] = useState(false);
  const [restante, setRestante] = useState(SEGUNDOS_POR_LUGAR);
  const siguienteRef = useRef<HTMLButtonElement>(null);
  const orden = ordenRecorrido(contenido);
  const total = orden.length;

  useEffect(() => {
    setRestante(SEGUNDOS_POR_LUGAR);
    if (paso === 0) siguienteRef.current?.focus();
  }, [paso]);

  useEffect(() => {
    if (paso === null || pausa || fichaAbierta) return;
    const timer = window.setInterval(() => {
      setRestante((r) => {
        if (r > 1) return r - 1;
        store.getState().avanzarRecorrido(total);
        return SEGUNDOS_POR_LUGAR;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [paso, pausa, fichaAbierta, store, total]);

  useEffect(() => {
    if (paso === null) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && store.getState().zonaAbierta === null) store.getState().salirRecorrido();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [paso, store]);

  if (paso === null) return null;
  const ubicacion = orden[paso];
  const lugar = contenido.lugares.find((l) => l.ubicacion === ubicacion);
  if (!lugar || !ubicacion) return null;

  return (
    <section
      aria-label="Recorrido rápido"
      className={`hud-pop-in pointer-events-auto absolute inset-x-4 bottom-4 mx-auto max-w-xl border-4 border-night bg-cream text-night shadow-[6px_6px_0_var(--night)] pointer-coarse:bottom-52 ${fichaAbierta ? 'opacity-0' : ''}`}
    >
      <div className="h-2 bg-sand" aria-hidden="true">
        <div className="h-full bg-teal" style={{ width: `${((paso + 1) / total) * 100}%` }} />
      </div>
      <div className="grid gap-2 p-4" aria-live="polite">
        <p className="font-mono text-xs">
          Recorrido rápido · {paso + 1} de {total}
          {!pausa && !fichaAbierta ? ` · sigue en ${restante} s` : ''}
        </p>
        <p className="font-display text-3xl uppercase leading-none">{lugar.nombre}</p>
        <p className="font-mono text-xs uppercase">{lugar.seccion}</p>
        <p className="text-sm">{lugar.bajada}</p>
        <div className="mt-1 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => store.getState().abrirZona(ubicacion)}
            className="border-2 border-night bg-pink px-3 py-1 font-display text-sm uppercase text-cream shadow-[3px_3px_0_var(--night)]"
          >
            {lugar.accion}
          </button>
          <button ref={siguienteRef} type="button" onClick={() => store.getState().avanzarRecorrido(total)} className={boton}>
            {paso + 1 < total ? 'Siguiente' : 'Terminar'}
          </button>
          <button type="button" aria-pressed={pausa} onClick={() => setPausa((p) => !p)} className={boton}>
            Pausa
          </button>
          <button type="button" onClick={() => store.getState().salirRecorrido()} className={boton}>
            Salir <span aria-hidden="true">(Esc)</span>
          </button>
        </div>
      </div>
    </section>
  );
}
