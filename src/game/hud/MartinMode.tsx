import { useStore } from 'zustand';
import type { GameStore } from '@/game/state/store';
import { ARMAS, WEAPONS } from '@/game/world/city/weapons';
import { useCoarsePointer } from './TouchControls';

/**
 * Modo Martín: la ciudad teñida de rojo (un velo que multiplica, debajo del HUD; los píxeles
 * siguen siendo parejos) y el cartel de arriba con el arma y las bajas. En el celular el
 * cartel es un botón que pasa a la siguiente arma.
 */
export function MartinTint({ store }: { store: GameStore }) {
  const modo = useStore(store, (s) => s.modoMartin);
  if (!modo) return null;
  return (
    <>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 mix-blend-multiply"
        style={{ background: 'color-mix(in oklab, var(--pink), var(--orange))' }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{ background: 'radial-gradient(ellipse at center, transparent 55%, color-mix(in oklab, var(--night) 55%, transparent))' }}
      />
    </>
  );
}

export function MartinBadge({ store }: { store: GameStore }) {
  const modo = useStore(store, (s) => s.modoMartin);
  const arma = useStore(store, (s) => s.arma);
  const bajas = useStore(store, (s) => s.bajas);
  const tactil = useCoarsePointer();
  if (!modo) return null;
  const contenido = (
    <>
      <span className="font-display text-lg uppercase leading-none text-coral">Modo Martín</span>
      <span className="flex gap-1 font-mono text-[11px]">
        {ARMAS.map((a, i) => (
          <span key={a} className={a === arma ? 'bg-coral px-1 text-night' : 'px-1 opacity-60'}>
            {tactil ? '' : `${i + 1} `}
            {WEAPONS[a].nombre}
          </span>
        ))}
      </span>
      <span className="font-mono text-[11px]">Bajas: {bajas}</span>
    </>
  );
  const caja = 'pointer-events-auto absolute left-1/2 top-12 grid -translate-x-1/2 justify-items-center gap-1 border-2 border-night bg-night/90 px-3 py-1 text-cream shadow-[3px_3px_0_var(--night)]';
  return tactil ? (
    <button type="button" onClick={() => store.getState().cambiarArma()} aria-label={`Modo Martín: ${WEAPONS[arma].nombre}. Tocá para cambiar de arma`} className={caja}>
      {contenido}
    </button>
  ) : (
    <div role="status" className={caja}>
      {contenido}
    </div>
  );
}
