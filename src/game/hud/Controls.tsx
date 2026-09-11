import { useStore } from 'zustand';
import type { GameStore } from '@/game/state/store';

interface Props {
  store: GameStore;
  onRotate: (direction: 1 | -1) => void;
}

const boton = 'flex items-center gap-2 border-2 border-night bg-cream px-3 py-1 text-night shadow-[3px_3px_0_var(--night)]';
const tecla = 'border-2 border-night bg-pink px-1 font-mono text-xs font-bold text-cream pointer-coarse:hidden';

/** Arriba a la izquierda: versión lectura, personaje, giro de cámara, sonido y la ayuda de teclas. */
export default function Controls({ store, onRotate }: Props) {
  const sonido = useStore(store, (s) => s.sonido);
  return (
    <div className="pointer-events-auto absolute left-4 top-4 flex flex-col items-start gap-2">
      <a href="/" className={`${boton} font-mono text-xs`}>
        <span aria-hidden="true">←</span>Versión lectura
      </a>
      <button type="button" onClick={() => store.getState().abrirSelector()} className={boton}>
        <kbd className={tecla}>C</kbd>
        <span className="font-mono text-xs">Personaje</span>
      </button>
      <div className="flex gap-2 pointer-coarse:hidden">
        <button type="button" onClick={() => onRotate(-1)} aria-label="Girar la cámara a la izquierda" className={boton}>
          <kbd className={tecla}>Q</kbd>
          <span className="font-mono text-xs" aria-hidden="true">
            ↶
          </span>
        </button>
        <button type="button" onClick={() => onRotate(1)} aria-label="Girar la cámara a la derecha" className={boton}>
          <span className="font-mono text-xs" aria-hidden="true">
            ↷
          </span>
          <kbd className={tecla}>R</kbd>
        </button>
      </div>
      <button type="button" aria-pressed={sonido} onClick={() => store.getState().alternarSonido()} className={boton}>
        <kbd className={tecla}>M</kbd>
        <span className="font-mono text-xs">Sonido: {sonido ? 'sí' : 'no'}</span>
      </button>
      <p className="hidden bg-night/70 px-2 py-1 font-mono text-xs text-cream pointer-fine:sm:block">
        WASD o flechas para caminar · E para entrar · Q y R para girar
      </p>
    </div>
  );
}
