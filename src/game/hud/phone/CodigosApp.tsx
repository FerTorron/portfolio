import { useId, useState } from 'react';
import { useStore } from 'zustand';
import type { Canje, GameStore } from '@/game/state/store';
import { ARMAS, WEAPONS } from '@/game/world/city/weapons';
import { useCoarsePointer } from '../TouchControls';
import { WeaponIcon } from '../WeaponIcon';

const boton = 'border-2 border-night bg-cream px-2 py-0.5 font-mono text-xs text-night aria-pressed:bg-pink aria-pressed:text-cream';
const principal = 'border-2 border-night px-3 py-1 font-display text-sm uppercase shadow-[3px_3px_0_var(--night)]';

const RESPUESTA: Record<Canje, string> = {
  ok: '¡Código canjeado! Se desbloqueó el Modo Martín y ya está prendido.',
  repetido: 'Ese código ya lo habías canjeado. Modo Martín prendido.',
  invalido: 'Ese código no existe.',
};

/** App Códigos del teléfono: canjear un código y, con el de Martín, prender el modo y elegir arma. */
export default function CodigosApp({ store }: { store: GameStore }) {
  const codigos = useStore(store, (s) => s.codigos);
  const modo = useStore(store, (s) => s.modoMartin);
  const arma = useStore(store, (s) => s.arma);
  const bajas = useStore(store, (s) => s.bajas);
  const tactil = useCoarsePointer();
  const [texto, setTexto] = useState('');
  const [respuesta, setRespuesta] = useState<Canje | null>(null);
  const inputId = useId();
  const desbloqueado = codigos.includes('martin');

  return (
    <div className="grid gap-4">
      <form
        className="grid gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (!texto.trim()) return;
          setRespuesta(store.getState().canjearCodigo(texto));
          setTexto('');
        }}
      >
        <label htmlFor={inputId} className="font-mono text-xs">
          Código
        </label>
        <div className="flex gap-2">
          <input
            id={inputId}
            type="text"
            value={texto}
            autoComplete="off"
            spellCheck={false}
            maxLength={24}
            onChange={(event) => setTexto(event.target.value)}
            className="min-w-0 flex-1 border-2 border-night bg-sand px-2 py-1 font-mono text-sm uppercase outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pink"
          />
          <button type="submit" className={`${principal} bg-pink text-cream`}>
            Canjear
          </button>
        </div>
        <p aria-live="polite" className={`font-mono text-xs ${respuesta === 'invalido' ? 'text-pink' : ''}`}>
          {respuesta ? RESPUESTA[respuesta] : '¿Te pasaron un código? Escribilo acá.'}
        </p>
      </form>

      {desbloqueado && (
        <section className="grid gap-2 border-2 border-night bg-night p-2 text-cream" aria-label="Modo Martín">
          <div className="flex items-center justify-between gap-2">
            <p className="font-display text-lg uppercase leading-none text-coral">Modo Martín</p>
            <button type="button" aria-pressed={modo} onClick={() => store.getState().alternarModoMartin()} className={boton}>
              {modo ? 'Prendido' : 'Apagado'}
            </button>
          </div>
          <div className="flex flex-wrap gap-1" role="group" aria-label="Arma">
            {ARMAS.map((a, i) => (
              <button key={a} type="button" aria-pressed={arma === a} onClick={() => store.getState().elegirArma(a)} className={`${boton} flex items-center gap-1.5`}>
                <WeaponIcon arma={a} scale={1} />
                {tactil ? '' : `${i + 1} `}
                {WEAPONS[a].nombre}
              </button>
            ))}
          </div>
          <p className="font-mono text-[11px]">
            {tactil
              ? 'El botón Tirar dispara hacia donde mirás (mantenelo con la AK). Las armas se cambian en el cartel de arriba.'
              : 'Clic o Espacio tiran hacia la mira (mantenelo con la AK). 1 a 4 o Q cambian el arma.'}
          </p>
          <p className="font-mono text-[11px]">Bajas en esta visita: {bajas}</p>
        </section>
      )}
    </div>
  );
}
