import { useStore } from 'zustand';
import { RADIO_STATIONS, stationLabel } from '@/game/audio/radio-stations';
import type { GameStore, RadioEstado } from '@/game/state/store';

const RADIO_ESTADO: Record<RadioEstado, string> = { apagada: '', sintonizando: '…', sonando: '', 'sin-senal': ' (sin señal)' };

interface Props {
  store: GameStore;
  hasMap: boolean;
  onRotate: (direction: 1 | -1) => void;
}

const boton = 'flex items-center gap-2 border-2 border-night bg-cream px-3 py-1 text-night shadow-[3px_3px_0_var(--night)]';
const tecla = 'border-2 border-night bg-pink px-1 font-mono text-xs font-bold text-cream pointer-coarse:hidden';

/** Arriba a la izquierda: versión lectura, mapa, personaje, giro, foto, radio, sonido y la ayuda de teclas. */
export default function Controls({ store, hasMap, onRotate }: Props) {
  const sonido = useStore(store, (s) => s.sonido);
  const liviano = useStore(store, (s) => s.liviano);
  const radio = useStore(store, (s) => s.radio);
  const radioEstado = useStore(store, (s) => s.radioEstado);
  const emisora = radio === null ? undefined : RADIO_STATIONS[radio];
  return (
    <div className="pointer-events-auto absolute left-4 top-4 flex flex-col items-start gap-2">
      <a href="/" className={`${boton} font-mono text-xs`}>
        <span aria-hidden="true">←</span>Versión lectura
      </a>
      {hasMap && (
        <button type="button" onClick={() => store.getState().abrirMapa()} className={boton}>
          <kbd className={tecla}>M</kbd>
          <span className="font-mono text-xs">Mapa</span>
        </button>
      )}
      <button type="button" onClick={() => store.getState().abrirSelector()} className={boton}>
        <kbd className={tecla}>C</kbd>
        <span className="font-mono text-xs">Personaje</span>
      </button>
      <button type="button" onClick={() => onRotate(1)} className={`${boton} pointer-coarse:hidden`}>
        <kbd className={tecla}>R</kbd>
        <span className="font-mono text-xs">Girar</span>
      </button>
      <button type="button" data-foco="foto" onClick={() => store.getState().abrirFoto()} className={boton}>
        <kbd className={tecla}>F</kbd>
        <span className="font-mono text-xs">Foto</span>
      </button>
      <button type="button" data-foco="telefono" onClick={() => store.getState().abrirTelefono()} className={boton}>
        <kbd className={tecla}>T</kbd>
        <span className="font-mono text-xs">Teléfono</span>
      </button>
      {/* La radio se maneja desde el teléfono (o con N): acá solo se ve qué suena. */}
      <p aria-live="polite" className={emisora ? 'border-2 border-night bg-orange px-2 py-0.5 font-mono text-xs text-night' : 'sr-only'}>
        {emisora ? `♪ ${stationLabel(emisora)}${RADIO_ESTADO[radioEstado]}` : ''}
      </p>
      <button type="button" aria-pressed={sonido} onClick={() => store.getState().alternarSonido()} className={boton}>
        <span className="font-mono text-xs">Sonido: {sonido ? 'sí' : 'no'}</span>
      </button>
      <button
        type="button"
        aria-pressed={liviano}
        title="Sin sombras y con menos gente y autos, para computadoras lentas"
        onClick={() => store.getState().alternarLiviano()}
        className={boton}
      >
        <span className="font-mono text-xs">Liviano: {liviano ? 'sí' : 'no'}</span>
      </button>
      <p className="hidden bg-night/70 px-2 py-1 font-mono text-xs text-cream pointer-fine:sm:block">
        WASD o flechas para caminar · Shift corre · E entrar · R girar · F foto · T teléfono · N radio · rueda: zoom
      </p>
    </div>
  );
}
