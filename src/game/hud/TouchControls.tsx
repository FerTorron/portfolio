import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { useStore } from 'zustand';
import type { Axis } from '@/game/core/input';
import { joystickAxis, knobOffset } from '@/game/core/joystick';
import type { GameStore } from '@/game/state/store';
import { WEAPONS } from '@/game/world/city/weapons';

interface Props {
  store: GameStore;
  /** Dirección que lee el motor cada frame; se escribe sin pasar por React. */
  axis: Axis;
  onInteract: () => void;
  /** Modo Martín: pega o tira con el arma. */
  onAttack: () => void;
  onRotate: () => void;
}

const TOUCH_QUERIES = ['(pointer: coarse)', '(max-width: 1023px)'] as const;

/**
 * Sin teclado a mano: pantalla táctil como puntero principal, o táctil y angosta (hay
 * celulares que se anuncian con puntero fino y mostraban la ayuda de teclas).
 */
export function sinTeclado() {
  return window.matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints > 0 && window.matchMedia('(max-width: 1023px)').matches);
}

export function useCoarsePointer() {
  const [coarse, setCoarse] = useState(sinTeclado);
  useEffect(() => {
    const queries = TOUCH_QUERIES.map((q) => window.matchMedia(q));
    const onChange = () => setCoarse(sinTeclado());
    for (const query of queries) query.addEventListener('change', onChange);
    return () => {
      for (const query of queries) query.removeEventListener('change', onChange);
    };
  }, []);
  return coarse;
}

/** Joystick abajo a la izquierda y botón E abajo a la derecha, solo con pantalla táctil. */
export default function TouchControls({ store, axis, onInteract, onAttack, onRotate }: Props) {
  const coarse = useCoarsePointer();
  const modo = useStore(store, (s) => s.modoMartin);
  const arma = useStore(store, (s) => s.arma);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const pointer = useRef<number | null>(null);

  const release = () => {
    pointer.current = null;
    axis.x = 0;
    axis.y = 0;
    axis.run = false;
    setKnob({ x: 0, y: 0 });
  };

  // Si los controles desaparecen con el dedo apoyado, el personaje no queda caminando.
  useEffect(
    () => () => {
      axis.x = 0;
      axis.y = 0;
    },
    [axis, coarse],
  );

  if (!coarse) return null;

  const follow = (event: PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const dx = event.clientX - (rect.left + rect.width / 2);
    const dy = event.clientY - (rect.top + rect.height / 2);
    const next = joystickAxis(dx, dy);
    axis.x = next.x;
    axis.y = next.y;
    axis.run = next.run === true;
    setKnob(knobOffset(dx, dy));
  };

  return (
    <>
      <div
        aria-hidden="true"
        onPointerDown={(event) => {
          pointer.current = event.pointerId;
          event.currentTarget.setPointerCapture(event.pointerId);
          follow(event);
        }}
        onPointerMove={(event) => {
          if (pointer.current === event.pointerId) follow(event);
        }}
        onPointerUp={release}
        onPointerCancel={release}
        className="pointer-events-auto absolute bottom-6 left-6 grid size-32 touch-none select-none place-items-center rounded-full border-4 border-night bg-cream/60"
      >
        <div
          className="size-14 rounded-full border-4 border-night bg-pink"
          style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }}
        />
      </div>
      <button
        type="button"
        onClick={onRotate}
        aria-label="Girar la cámara"
        className="pointer-events-auto absolute bottom-32 right-8 grid size-14 touch-none select-none place-items-center rounded-full border-4 border-night bg-cream font-mono text-xs font-bold text-night shadow-[3px_3px_0_var(--night)]"
      >
        Girar
      </button>
      {modo && (
        <button
          type="button"
          // Se aprieta al tocar (no al soltar) y, con la AK, sigue tirando mientras el dedo está apoyado.
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId);
            axis.fire = true;
            onAttack();
          }}
          onPointerUp={() => {
            axis.fire = false;
          }}
          onPointerCancel={() => {
            axis.fire = false;
          }}
          aria-label={`Tirar con ${WEAPONS[arma].nombre}`}
          className="pointer-events-auto absolute bottom-10 right-30 grid size-16 touch-none select-none place-items-center rounded-full border-4 border-night bg-coral font-mono text-xs font-bold text-night shadow-[3px_3px_0_var(--night)]"
        >
          {arma === 'puno' ? 'Piña' : 'Tirar'}
        </button>
      )}
      <button
        type="button"
        onClick={onInteract}
        aria-label="Interactuar"
        className="pointer-events-auto absolute bottom-8 right-6 grid size-20 touch-none select-none place-items-center rounded-full border-4 border-night bg-pink font-display text-3xl text-cream shadow-[4px_4px_0_var(--night)]"
      >
        E
      </button>
    </>
  );
}
