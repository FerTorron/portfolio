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

/** Todas las teclas, en el desplegable de la ayuda. */
const TECLAS: readonly { tecla: string; accion: string; soloConMapa?: boolean }[] = [
  { tecla: 'WASD o flechas', accion: 'Caminar' },
  { tecla: 'Shift', accion: 'Correr' },
  { tecla: 'E', accion: 'Entrar a un lugar o tomar el colectivo' },
  { tecla: 'R', accion: 'Girar la cámara' },
  { tecla: 'T', accion: 'Teléfono' },
  { tecla: 'M', accion: 'Mapa', soloConMapa: true },
  { tecla: 'C', accion: 'Personaje' },
  { tecla: 'F', accion: 'Modo foto' },
  { tecla: 'N', accion: 'Cambiar de radio' },
  { tecla: 'Rueda', accion: 'Acercar o alejar' },
];

/**
 * Arriba a la izquierda: primero cómo moverse (con el resto de las teclas desplegable),
 * después versión lectura, mapa, personaje, giro, foto, teléfono, radio, sonido y modo rendimiento.
 */
export default function Controls({ store, hasMap, onRotate }: Props) {
  const sonido = useStore(store, (s) => s.sonido);
  const liviano = useStore(store, (s) => s.liviano);
  const radio = useStore(store, (s) => s.radio);
  const radioEstado = useStore(store, (s) => s.radioEstado);
  const emisora = radio === null ? undefined : RADIO_STATIONS[radio];
  return (
    <div className="pointer-events-auto absolute left-4 top-4 flex flex-col items-start gap-2">
      {/* Solo con teclado: en pantallas táctiles están los controles en pantalla. */}
      <details className="group hidden border-2 border-night bg-night/85 font-mono text-xs text-cream pointer-fine:sm:block">
        <summary className="flex cursor-pointer list-none items-center gap-2 px-2 py-1 [&::-webkit-details-marker]:hidden">
          <span>WASD o flechas caminar · Shift correr · E entrar</span>
          <span className="border border-cream/60 px-1 group-open:bg-cream group-open:text-night">
            Teclas <span aria-hidden="true">▾</span>
          </span>
        </summary>
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 border-t border-cream/30 px-2 py-2">
          {TECLAS.filter((t) => !t.soloConMapa || hasMap).map((t) => (
            <div key={t.tecla} className="contents">
              <dt>
                <kbd className="border border-cream/60 px-1">{t.tecla}</kbd>
              </dt>
              <dd>{t.accion}</dd>
            </div>
          ))}
        </dl>
      </details>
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
        title="Sin sombras ni luces de faroles, con menos gente y autos: para computadoras lentas"
        onClick={() => store.getState().alternarLiviano()}
        className={boton}
      >
        <span className="font-mono text-xs">Modo rendimiento: {liviano ? 'sí' : 'no'}</span>
      </button>
    </div>
  );
}
