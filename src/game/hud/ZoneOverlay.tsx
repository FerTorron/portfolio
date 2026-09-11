import { useEffect, useId, useRef, type MouseEvent } from 'react';
import { useStore } from 'zustand';
import LugarContenido from '@/components/shared/LugarContenido';
import type { ContenidoData } from '@/lib/contenido';
import type { GameStore } from '@/game/state/store';
import { countRender } from './render-count';

interface Props {
  store: GameStore;
  contenido: ContenidoData;
}

/**
 * Ficha de la zona abierta. Usa <dialog> con showModal(): el foco queda adentro,
 * Escape cierra y el resto de la página queda inerte sin código extra.
 */
export default function ZoneOverlay({ store, contenido }: Props) {
  countRender('overlay');
  const abierta = useStore(store, (s) => s.zonaAbierta);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (abierta && !dialog.open) {
      dialog.showModal();
      dialog.querySelector('[data-overlay-scroll]')?.scrollTo(0, 0);
      // showModal enfoca el primer botón; el foco va al título para que se lea primero.
      document.getElementById(titleId)?.focus();
    } else if (!abierta && dialog.open) {
      dialog.close();
    }
  }, [abierta, titleId]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    // Escape (y cualquier otro cierre nativo) se refleja en el store.
    const onClose = () => store.getState().cerrarZona();
    dialog.addEventListener('close', onClose);
    return () => dialog.removeEventListener('close', onClose);
  }, [store]);

  const cerrar = () => store.getState().cerrarZona();

  // Un click que empieza o termina adentro (por ejemplo, al seleccionar texto) también
  // llega con el <dialog> como target: solo cierra si empezó y terminó fuera de la tarjeta.
  const pressedOnBackdrop = useRef(false);
  const isOnBackdrop = (event: MouseEvent<HTMLDialogElement>) => {
    if (event.target !== event.currentTarget) return false;
    const rect = event.currentTarget.getBoundingClientRect();
    return (
      event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom
    );
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onPointerDown={(event) => {
        pressedOnBackdrop.current = isOnBackdrop(event);
      }}
      onClick={(event) => {
        if (pressedOnBackdrop.current && isOnBackdrop(event)) cerrar();
        pressedOnBackdrop.current = false;
      }}
      className="hud-dialog pointer-events-auto m-auto max-h-[calc(100dvh-2rem)] w-[min(56rem,calc(100vw-2rem))] overflow-hidden border-4 border-night bg-cream p-0 text-night shadow-[8px_8px_0_var(--night)] backdrop:bg-night/70"
    >
      <div className="flex max-h-[calc(100dvh-2rem-8px)] flex-col">
        <div className="sky-sunset h-3 shrink-0" aria-hidden="true" />
        <div className="flex shrink-0 justify-end px-4 pt-3">
          <button type="button" onClick={cerrar} className="font-mono text-sm underline underline-offset-4">
            Cerrar <span aria-hidden="true">(Esc)</span>
          </button>
        </div>
        <div data-overlay-scroll className="overflow-y-auto px-6 pb-8 sm:px-10">
          {abierta && <LugarContenido ubicacion={abierta} contenido={contenido} titleId={titleId} />}
        </div>
      </div>
    </dialog>
  );
}
