import { useStore } from 'zustand';
import type { GameStore } from '@/game/state/store';
import { transitById } from '@/game/world/city/transit';

interface Props {
  store: GameStore;
}

/** Colectivo de perfil en píxeles: carrocería, franja, ventanillas y ruedas. */
function Colectivo() {
  return (
    <svg viewBox="0 0 40 16" className="w-64 sm:w-96" shapeRendering="crispEdges" aria-hidden="true">
      <rect x="1" y="2" width="38" height="11" fill="var(--night)" />
      <rect x="2" y="3" width="36" height="9" fill="var(--teal)" />
      <rect x="2" y="9" width="36" height="1" fill="var(--pink)" />
      {[4, 10, 16, 22, 28].map((x) => (
        <rect key={x} x={x} y="4" width="4" height="4" fill="var(--sky)" />
      ))}
      <rect x="34" y="4" width="3" height="6" fill="var(--cream)" />
      <rect x="37" y="10" width="1" height="1" fill="var(--amber)" />
      {[8, 30].map((x) => (
        <g key={x}>
          <rect x={x - 3} y="11" width="6" height="4" fill="var(--night)" />
          <rect x={x - 1} y="12" width="2" height="2" fill="var(--sand)" />
        </g>
      ))}
    </svg>
  );
}

/** Formación del subte con las ventanillas prendidas. */
function Subte() {
  return (
    <svg viewBox="0 0 48 12" className="w-72 sm:w-[28rem]" shapeRendering="crispEdges" aria-hidden="true">
      <rect x="0" y="1" width="48" height="10" fill="var(--line)" />
      <rect x="1" y="2" width="46" height="8" fill="var(--sand)" />
      <rect x="1" y="7" width="46" height="1" fill="var(--coral)" />
      {[3, 9, 15, 25, 31, 37].map((x) => (
        <rect key={x} x={x} y="3" width="4" height="3" fill="var(--amber)" />
      ))}
      <rect x="21" y="3" width="2" height="7" fill="var(--line)" />
      <rect x="44" y="3" width="2" height="3" fill="var(--cream)" />
    </svg>
  );
}

/**
 * Viaje en curso: tapa la pantalla con el colectivo o el subte cruzando mientras el
 * jugador cambia de lugar. Dura lo que VIAJE_MS; el cambio de lugar pasa a la mitad.
 */
export default function TravelScreen({ store }: Props) {
  const viaje = useStore(store, (s) => s.viaje);
  if (!viaje) return null;
  const hasta = transitById(viaje.hasta);
  const subte = hasta?.kind === 'subte';
  return (
    <div
      role="status"
      className={`pointer-events-auto fixed inset-0 z-40 grid place-content-center gap-6 overflow-hidden text-center ${subte ? 'bg-night text-cream' : 'sky-sunset text-night'}`}
    >
      {subte && (
        <div className="viaje-luces absolute inset-x-0 top-1/3 h-2" aria-hidden="true" />
      )}
      <div className="viaje-cruza">{subte ? <Subte /> : <Colectivo />}</div>
      <p className="font-mono text-sm">{subte ? 'Próxima estación' : 'Próxima parada'}</p>
      <p className="font-display text-4xl uppercase leading-none drop-shadow-[3px_3px_0_var(--night)] sm:text-6xl">{hasta?.nombre ?? ''}</p>
    </div>
  );
}
