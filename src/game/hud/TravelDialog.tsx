import { useEffect, useId, useRef } from 'react';
import { useStore } from 'zustand';
import type { GameStore } from '@/game/state/store';
import { destinationsFrom, transitById } from '@/game/world/city/transit';

interface Props {
  store: GameStore;
}

const principal = 'border-2 border-night px-3 py-1 font-display text-sm uppercase shadow-[3px_3px_0_var(--night)]';

/** Junto a una parada o boca de subte (E): adónde ir, o el recorrido rápido desde el colectivo. */
export default function TravelDialog({ store }: Props) {
  const abierto = useStore(store, (s) => s.viajeAbierto);
  const desde = useStore(store, (s) => s.transporteCercano);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const origen = desde ? transitById(desde) : null;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (abierto && !dialog.open) {
      dialog.showModal();
      document.getElementById(titleId)?.focus();
    } else if (!abierto && dialog.open) {
      dialog.close();
    }
  }, [abierto, titleId]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const onClose = () => store.getState().cerrarViaje();
    dialog.addEventListener('close', onClose);
    return () => dialog.removeEventListener('close', onClose);
  }, [store]);

  const subte = origen?.kind === 'subte';
  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      className="hud-dialog pointer-events-auto m-auto w-[min(26rem,calc(100vw-2rem))] border-4 border-night bg-cream p-0 text-night shadow-[8px_8px_0_var(--night)] backdrop:bg-night/60"
    >
      <div className={subte ? 'h-3 bg-night' : 'sky-sunset h-3'} aria-hidden="true" />
      <div className="grid gap-3 p-5">
        <h2 id={titleId} tabIndex={-1} className="font-display text-2xl uppercase leading-none outline-none">
          {subte ? 'Bajar al subte' : 'Tomar el colectivo'}
        </h2>
        {origen && <p className="font-mono text-xs">Estás en {origen.nombre}. ¿Adónde vas?</p>}
        <ul className="grid gap-2">
          {(desde ? destinationsFrom(desde) : []).map((stop) => (
            <li key={stop.id}>
              <button
                type="button"
                onClick={() => store.getState().viajarA(stop.id)}
                className={`${principal} w-full text-left ${subte ? 'bg-sky text-night' : 'bg-teal text-cream'}`}
              >
                {stop.nombre}
              </button>
            </li>
          ))}
        </ul>
        {!subte && (
          <button type="button" onClick={() => store.getState().empezarRecorrido()} className={`${principal} bg-amber text-night`}>
            Recorrido rápido por los lugares
          </button>
        )}
        <button type="button" onClick={() => store.getState().cerrarViaje()} className="justify-self-start font-mono text-sm underline underline-offset-4">
          Me quedo <span aria-hidden="true">(Esc)</span>
        </button>
      </div>
    </dialog>
  );
}
