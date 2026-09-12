import { useEffect, useRef, useState } from 'react';
import type { GameStore } from '@/game/state/store';
import type { DayClock } from '@/game/world/day-clock';
import type { Weather } from '@/game/world/weather';

export interface Postal {
  canvas: HTMLCanvasElement;
  hora: string;
}

interface Props {
  store: GameStore;
  clock: DayClock | null;
  /** Solo si la escena tiene clima: si no, el botón de lluvia no haría nada. */
  weather: Weather | null;
  onRotate: (direction: 1 | -1) => void;
  onCapture: () => Postal | null;
}

const boton =
  'border-2 border-night bg-cream px-2 py-1 font-mono text-xs text-night shadow-[2px_2px_0_var(--night)] aria-pressed:bg-pink aria-pressed:text-cream';

/** Modo foto (tecla F): sin HUD, con una barra para girar, mover la hora, elegir el clima y sacar una postal. */
export default function PhotoMode({ store, clock, weather, onRotate, onCapture }: Props) {
  const [postal, setPostal] = useState<{ url: string; nombre: string } | null>(null);
  const [lluvia, setLluvia] = useState(weather?.clima === 'lluvia');
  const mounted = useRef(true);
  const sacarRef = useRef<HTMLButtonElement>(null);
  const descargarRef = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    mounted.current = true;
    // Al entrar, el foco va a la barra: el botón que abrió el modo foto ya no existe.
    sacarRef.current?.focus();
    return () => {
      mounted.current = false;
    };
  }, []);

  // La imagen no se libera acá: queda en la galería del teléfono, que suelta las viejas.
  useEffect(() => {
    if (postal) descargarRef.current?.focus();
    else sacarRef.current?.focus();
  }, [postal]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      if (postal) setPostal(null);
      else store.getState().cerrarFoto();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [postal, store]);

  const sacar = () => {
    const shot = onCapture();
    if (!shot) return;
    shot.canvas.toBlob((blob) => {
      // Si se salió del modo foto mientras se armaba la imagen, no queda nada colgado.
      if (!blob || !mounted.current) return;
      const guardada = { url: URL.createObjectURL(blob), nombre: `vice-aires-${shot.hora.replace(':', '')}.png` };
      store.getState().guardarPostal(guardada);
      setPostal(guardada);
    }, 'image/png');
  };

  return (
    <>
      <div
        role="group"
        aria-label="Modo foto"
        inert={postal !== null}
        className="pointer-events-auto absolute bottom-4 left-1/2 flex w-max max-w-[calc(100vw-2rem)] -translate-x-1/2 flex-wrap items-center justify-center gap-2 border-2 border-night bg-cream p-2 shadow-[4px_4px_0_var(--night)]"
      >
        <span className="font-display text-lg uppercase text-night">Modo foto</span>
        <button type="button" onClick={() => onRotate(1)} className={boton}>
          Girar
        </button>
        {clock && (
          <>
            <button type="button" onClick={() => clock.shift(-60)} className={boton}>
              −1 h
            </button>
            <button type="button" onClick={() => clock.shift(60)} className={boton}>
              +1 h
            </button>
          </>
        )}
        {weather && (
          <button
            type="button"
            aria-pressed={lluvia}
            onClick={() => {
              const next = !lluvia;
              weather.set(next ? 'lluvia' : 'despejado');
              setLluvia(next);
            }}
            className={boton}
          >
            Lluvia
          </button>
        )}
        <button
          ref={sacarRef}
          type="button"
          onClick={sacar}
          className="border-2 border-night bg-pink px-3 py-1 font-display text-sm uppercase text-cream shadow-[3px_3px_0_var(--night)]"
        >
          Sacar postal
        </button>
        <button type="button" onClick={() => store.getState().cerrarFoto()} className={boton}>
          Salir (F)
        </button>
      </div>
      {postal && (
        <div role="dialog" aria-modal="true" aria-label="Tu postal" className="pointer-events-auto absolute inset-0 grid place-content-center gap-3 bg-night/70 p-4">
          <img src={postal.url} alt="Postal de Vice Aires" className="max-h-[70dvh] max-w-[90vw] border-4 border-night [image-rendering:pixelated]" />
          <div className="flex justify-center gap-3">
            <a
              ref={descargarRef}
              href={postal.url}
              download={postal.nombre}
              className="border-2 border-night bg-amber px-3 py-1 font-display text-sm uppercase text-night shadow-[3px_3px_0_var(--night)]"
            >
              Descargar
            </a>
            <button type="button" onClick={() => setPostal(null)} className={boton}>
              Otra foto
            </button>
          </div>
        </div>
      )}
    </>
  );
}
