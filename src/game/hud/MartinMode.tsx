import { useStore } from 'zustand';
import type { GameStore } from '@/game/state/store';
import { ARMAS, WEAPONS } from '@/game/world/city/weapons';
import { useCoarsePointer } from './TouchControls';
import { WeaponIcon } from './WeaponIcon';

/**
 * Modo Martín: la ciudad teñida de rojo (un velo que multiplica, debajo del HUD; los píxeles
 * siguen siendo parejos).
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

/**
 * El cartel del modo, arriba al centro: el arma en uso grande (salta al cambiar), las cuatro
 * siluetas con su tecla y el contador de bajas, que salta con cada una. En el celular las
 * siluetas son botones.
 */
export function MartinBadge({ store }: { store: GameStore }) {
  const modo = useStore(store, (s) => s.modoMartin);
  const arma = useStore(store, (s) => s.arma);
  const bajas = useStore(store, (s) => s.bajas);
  const tactil = useCoarsePointer();
  if (!modo) return null;
  return (
    <div className="pointer-events-auto absolute left-1/2 top-12 flex -translate-x-1/2 items-stretch border-2 border-night bg-night/90 text-cream shadow-[3px_3px_0_var(--night)] bajo:top-2">
      <div className="grid content-center justify-items-center gap-1 px-3 py-1.5">
        <span className="font-mono text-[10px] uppercase tracking-widest text-coral">Modo Martín</span>
        <span key={arma} className="hud-pop-in grid h-8 place-content-center text-amber">
          <WeaponIcon arma={arma} scale={arma === 'puno' ? 3 : 2} />
        </span>
        <span className="font-display text-sm uppercase leading-none">{WEAPONS[arma].nombre}</span>
      </div>
      <ul className="grid grid-cols-2 gap-1 border-x-2 border-panel p-1.5" aria-label="Armas">
        {ARMAS.map((a, i) => {
          const elegida = a === arma;
          const contenido = (
            <>
              {!tactil && <span className="font-mono text-[10px] leading-none">{i + 1}</span>}
              <WeaponIcon arma={a} scale={2} />
            </>
          );
          const clase = `flex h-8 min-w-16 items-center justify-center gap-1.5 border-2 px-1 ${elegida ? 'border-coral bg-coral text-night' : 'border-panel text-cream/70'}`;
          return (
            <li key={a}>
              {tactil ? (
                <button type="button" aria-pressed={elegida} aria-label={WEAPONS[a].nombre} onClick={() => store.getState().elegirArma(a)} className={`${clase} w-full`}>
                  {contenido}
                </button>
              ) : (
                <span className={clase} title={WEAPONS[a].nombre}>
                  {contenido}
                  <span className="sr-only">{WEAPONS[a].nombre}</span>
                </span>
              )}
            </li>
          );
        })}
      </ul>
      <div className="grid content-center justify-items-center px-3 py-1.5" role="status" aria-label={`Bajas: ${bajas}`}>
        <span key={bajas} className={`font-display text-3xl leading-none ${bajas > 0 ? 'bajas-pop text-coral' : 'text-cream/60'}`}>
          {String(bajas).padStart(2, '0')}
        </span>
        <span className="font-mono text-[10px] uppercase tracking-widest">Bajas</span>
      </div>
    </div>
  );
}
