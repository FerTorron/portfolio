import { useStore } from 'zustand';
import { RADIO_STATIONS, stationLabel } from '@/game/audio/radio-stations';
import type { GameStore, RadioEstado } from '@/game/state/store';
import { useCoarsePointer } from './TouchControls';

const RADIO_ESTADO: Record<RadioEstado, string> = { apagada: '', sintonizando: '…', sonando: '', 'sin-senal': ' (sin señal)' };

interface Props {
  store: GameStore;
  hasMap: boolean;
}

const boton = 'flex items-center gap-2 border-2 border-night bg-cream px-3 py-1 font-mono text-xs text-night shadow-[3px_3px_0_var(--night)]';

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
 * Arriba a la izquierda. Con teclado y mouse: la ayuda de cómo moverse y, desplegable, todas
 * las teclas más sonido y modo rendimiento (los botones de mapa, personaje, foto y teléfono
 * sobran: están las teclas). Sin teclado (celular): los botones y nada que hable de teclas.
 */
export default function Controls({ store, hasMap }: Props) {
  const sonido = useStore(store, (s) => s.sonido);
  const liviano = useStore(store, (s) => s.liviano);
  const radio = useStore(store, (s) => s.radio);
  const radioEstado = useStore(store, (s) => s.radioEstado);
  const emisora = radio === null ? undefined : RADIO_STATIONS[radio];
  const tactil = useCoarsePointer();

  const ajustes = (
    <>
      <button type="button" aria-pressed={sonido} onClick={() => store.getState().alternarSonido()} className={boton}>
        Sonido: {sonido ? 'sí' : 'no'}
      </button>
      <button
        type="button"
        aria-pressed={liviano}
        title="Sin sombras ni luces de faroles, con menos gente y autos: para computadoras lentas"
        onClick={() => store.getState().alternarLiviano()}
        className={boton}
      >
        Modo rendimiento: {liviano ? 'sí' : 'no'}
      </button>
    </>
  );

  return (
    <div className="pointer-events-auto absolute left-4 top-4 flex flex-col items-start gap-2">
      {!tactil && (
        <details className="group border-2 border-night bg-night/85 font-mono text-xs text-cream">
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
          <div className="flex flex-wrap gap-2 border-t border-cream/30 px-2 py-2">{ajustes}</div>
        </details>
      )}
      <a href="/" className={boton}>
        <span aria-hidden="true">←</span>Versión lectura
      </a>
      {tactil && (
        // En el celular casi todo va en un menú: la columna de botones tapaba el joystick con el celular acostado.
        <div className="flex items-start gap-2">
          <details className="group">
            <summary className={`${boton} cursor-pointer list-none [&::-webkit-details-marker]:hidden`}>
              Menú <span aria-hidden="true">▾</span>
            </summary>
            <div className="mt-2 flex flex-col items-start gap-2">
              {hasMap && (
                <button type="button" onClick={() => store.getState().abrirMapa()} className={boton}>
                  Mapa
                </button>
              )}
              <button type="button" onClick={() => store.getState().abrirSelector()} className={boton}>
                Personaje
              </button>
              <button type="button" data-foco="foto" onClick={() => store.getState().abrirFoto()} className={boton}>
                Foto
              </button>
              {ajustes}
            </div>
          </details>
          <button type="button" data-foco="telefono" onClick={() => store.getState().abrirTelefono()} className={boton}>
            Teléfono
          </button>
        </div>
      )}
      {/* La radio se maneja desde el teléfono (o con N): acá solo se ve qué suena. */}
      <p aria-live="polite" className={emisora ? 'border-2 border-night bg-orange px-2 py-0.5 font-mono text-xs text-night' : 'sr-only'}>
        {emisora ? `♪ ${stationLabel(emisora)}${RADIO_ESTADO[radioEstado]}` : ''}
      </p>
    </div>
  );
}
