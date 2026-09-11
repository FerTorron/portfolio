import { useEffect, useId, useMemo, useRef, type MouseEvent } from 'react';
import { useStore } from 'zustand';
import { readPalette, type PaletteToken } from '@/game/core/palette';
import { createPlayerSheet } from '@/game/entities/art/player-sheet';
import { PERSONAJE_POR_DEFECTO, type GameStore, type Personaje } from '@/game/state/store';
import { drawCharacterPreview } from './character-preview';
import { countRender } from './render-count';

interface Props {
  store: GameStore;
}

const NOMBRES: Record<PaletteToken, string> = {
  cream: 'Crema',
  sand: 'Arena',
  peach: 'Durazno',
  sky: 'Cielo',
  night: 'Noche',
  panel: 'Violeta oscuro',
  line: 'Ciruela',
  pink: 'Rosa',
  coral: 'Coral',
  orange: 'Naranja',
  amber: 'Ámbar',
  teal: 'Turquesa',
  violet: 'Violeta',
};

const OPCIONES: readonly { slot: keyof Personaje; label: string; tokens: readonly PaletteToken[] }[] = [
  { slot: 'skin', label: 'Piel', tokens: ['cream', 'sand', 'peach', 'amber', 'orange', 'coral'] },
  { slot: 'hair', label: 'Pelo', tokens: ['night', 'line', 'violet', 'pink', 'orange', 'amber', 'teal', 'cream'] },
  { slot: 'shirt', label: 'Remera', tokens: ['pink', 'coral', 'orange', 'amber', 'teal', 'sky', 'violet', 'night', 'cream'] },
];

/** Selector de personaje (tecla C): cambia los colores del sprite en vivo y los guarda. */
export default function CharacterSelector({ store }: Props) {
  countRender('selector');
  const abierto = useStore(store, (s) => s.selectorAbierto);
  const personaje = useStore(store, (s) => s.personaje);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const previewRef = useRef<HTMLCanvasElement>(null);
  const titleId = useId();
  const palette = useMemo(() => readPalette(), []);
  const sheet = useMemo(() => createPlayerSheet(palette), [palette]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (abierto && !dialog.open) {
      dialog.showModal();
      document.getElementById(titleId)?.focus();
    } else if (!abierto && dialog.open) {
      dialog.close();
    }
  }, [abierto, titleId]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const onClose = () => store.getState().cerrarSelector();
    dialog.addEventListener('close', onClose);
    return () => dialog.removeEventListener('close', onClose);
  }, [store]);

  useEffect(() => {
    const canvas = previewRef.current;
    if (!canvas) return;
    const colors = { skin: palette[personaje.skin], shirt: palette[personaje.shirt], hair: palette[personaje.hair] };
    drawCharacterPreview(canvas, sheet, colors, palette);
  }, [personaje, palette, sheet]);

  const elegir = (slot: keyof Personaje, token: PaletteToken) => {
    store.getState().setPersonaje({ ...store.getState().personaje, [slot]: token });
  };
  const cerrar = () => store.getState().cerrarSelector();

  const pressedOnBackdrop = useRef(false);
  const isOnBackdrop = (event: MouseEvent<HTMLDialogElement>) => {
    if (event.target !== event.currentTarget) return false;
    const rect = event.currentTarget.getBoundingClientRect();
    return event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom;
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onPointerDown={(event) => {
        pressedOnBackdrop.current = isOnBackdrop(event);
      }}
      onClick={(event) => {
        if (pressedOnBackdrop.current && isOnBackdrop(event)) cerrar();
        pressedOnBackdrop.current = false;
      }}
      className="hud-dialog pointer-events-auto m-auto max-h-[calc(100dvh-2rem)] w-[min(36rem,calc(100vw-2rem))] overflow-y-auto border-4 border-night bg-cream p-0 text-night shadow-[8px_8px_0_var(--night)] backdrop:bg-night/70"
    >
      <div className="sky-sunset h-3" aria-hidden="true" />
      <div className="grid gap-6 p-6 sm:grid-cols-[auto_1fr] sm:p-8">
        <canvas
          ref={previewRef}
          width={32}
          height={48}
          role="img"
          aria-label="Vista previa del personaje"
          className="mx-auto h-48 w-32 border-2 border-night bg-sand [image-rendering:pixelated]"
        />
        <div className="grid content-start gap-4">
          <h2 id={titleId} tabIndex={-1} className="font-display text-3xl uppercase leading-none outline-none">
            Tu personaje
          </h2>
          {OPCIONES.map(({ slot, label, tokens }) => (
            <fieldset key={slot}>
              <legend className="font-mono text-sm">{label}</legend>
              <div className="mt-2 flex flex-wrap gap-2">
                {tokens.map((token) => (
                  <label key={token} className="cursor-pointer" title={NOMBRES[token]}>
                    <input
                      type="radio"
                      name={`${titleId}-${slot}`}
                      value={token}
                      checked={personaje[slot] === token}
                      onChange={() => elegir(slot, token)}
                      className="peer sr-only"
                    />
                    <span
                      aria-hidden="true"
                      style={{ background: `var(--${token})` }}
                      className="block size-8 border-2 border-night peer-checked:shadow-[0_0_0_2px_var(--cream),0_0_0_5px_var(--night)] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-4 peer-focus-visible:outline-pink"
                    />
                    <span className="sr-only">{NOMBRES[token]}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={cerrar}
              className="border-2 border-night bg-pink px-4 py-1 font-display text-lg uppercase text-cream shadow-[3px_3px_0_var(--night)]"
            >
              Listo
            </button>
            <button
              type="button"
              onClick={() => store.getState().setPersonaje(PERSONAJE_POR_DEFECTO)}
              className="font-mono text-sm underline underline-offset-4"
            >
              Volver al original
            </button>
            <span className="font-mono text-xs opacity-70">C o Esc para cerrar</span>
          </div>
        </div>
      </div>
    </dialog>
  );
}
