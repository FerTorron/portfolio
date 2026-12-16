import { useStore } from 'zustand';
import type { ContenidoData } from '@/lib/contenido';
import type { GameStore } from '@/game/state/store';
import { transitById } from '@/game/world/city/transit';
import { countRender } from './render-count';

interface Props {
  store: GameStore;
  contenido: ContenidoData;
}

const tarjeta = 'hud-pop-in pointer-events-auto flex items-center gap-3 border-2 border-night bg-cream px-4 py-2 text-night shadow-[4px_4px_0_var(--night)]';

/**
 * "E · Entrar · Torre Reclee", abajo al centro; junto a una parada, "E · Tomar el
 * colectivo". También se puede tocar o clickear.
 */
export default function Prompt({ store, contenido }: Props) {
  countRender('prompt');
  const cercana = useStore(store, (s) => s.zonaCercana);
  const abierta = useStore(store, (s) => s.zonaAbierta);
  const transporte = useStore(store, (s) => s.transporteCercano);
  const viajando = useStore(store, (s) => s.viajeAbierto || s.viaje !== null || s.recorrido !== null);
  const lugar = cercana ? contenido.lugares.find((l) => l.ubicacion === cercana) : undefined;
  const parada = !lugar && transporte && !viajando ? transitById(transporte) : null;

  return (
    // Con controles táctiles sube: abajo quedan el joystick y los botones Girar y E.
    <div aria-live="polite" className="absolute inset-x-0 bottom-8 flex justify-center px-4 pointer-coarse:bottom-52 bajo:bottom-4! bajo:px-44!">
      {lugar && (
        <button
          type="button"
          onClick={() => store.getState().abrirZona(lugar.ubicacion)}
          // Con el overlay abierto se oculta pero no se desmonta: si se abrió con un click
          // acá, el <dialog> le devuelve el foco al cerrarse. Con opacidad y no con
          // visibility:hidden, que le sacaría el foco antes de que el diálogo lo registre.
          className={`${tarjeta} ${abierta === null ? '' : 'opacity-0'}`}
        >
          <kbd className="border-2 border-night bg-pink px-2 font-mono text-sm font-bold text-cream">E</kbd>
          <span className="font-mono text-sm">{lugar.accion}</span>
          <span className="font-display text-lg uppercase leading-none">{lugar.nombre}</span>
        </button>
      )}
      {parada && (
        <button type="button" onClick={() => store.getState().abrirViaje()} className={tarjeta}>
          <kbd className="border-2 border-night bg-pink px-2 font-mono text-sm font-bold text-cream">E</kbd>
          <span className="font-mono text-sm">{parada.kind === 'subte' ? 'Bajar al subte' : 'Tomar el colectivo'}</span>
          <span className="font-display text-lg uppercase leading-none">{parada.nombre}</span>
        </button>
      )}
    </div>
  );
}
