import { useStore } from 'zustand';
import type { ContenidoData } from '@/lib/contenido';
import type { GameStore } from '@/game/state/store';
import { countRender } from './render-count';

interface Props {
  store: GameStore;
  contenido: ContenidoData;
}

/** "E · Entrar · Torre Reclee", abajo al centro. También se puede tocar o clickear. */
export default function Prompt({ store, contenido }: Props) {
  countRender('prompt');
  const cercana = useStore(store, (s) => s.zonaCercana);
  const abierta = useStore(store, (s) => s.zonaAbierta);
  const lugar = cercana ? contenido.lugares.find((l) => l.ubicacion === cercana) : undefined;

  return (
    <div aria-live="polite" className="absolute inset-x-0 bottom-8 flex justify-center px-4">
      {lugar && abierta === null && (
        <button
          type="button"
          onClick={() => store.getState().abrirZona(lugar.ubicacion)}
          className="pointer-events-auto flex items-center gap-3 border-2 border-night bg-cream px-4 py-2 text-night shadow-[4px_4px_0_var(--night)]"
        >
          <kbd className="border-2 border-night bg-pink px-2 font-mono text-sm font-bold text-cream">E</kbd>
          <span className="font-mono text-sm">{lugar.accion}</span>
          <span className="font-display text-lg uppercase leading-none">{lugar.nombre}</span>
        </button>
      )}
    </div>
  );
}
