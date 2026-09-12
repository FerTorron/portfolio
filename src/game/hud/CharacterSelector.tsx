import { useEffect, useId, useMemo, useRef, type MouseEvent } from 'react';
import { useStore } from 'zustand';
import { readPalette, type PaletteToken } from '@/game/core/palette';
import { cachedCharacterSheet } from '@/game/entities/art/player-sheet';
import {
  OPCIONES_ESTILO,
  PERSONAJE_POR_DEFECTO,
  estiloDe,
  type ColorSlot,
  type EstiloSlot,
  type GameStore,
  type Personaje,
} from '@/game/state/store';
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

const COLORES: readonly { slot: ColorSlot; label: string; tokens: readonly PaletteToken[] }[] = [
  { slot: 'skin', label: 'Piel', tokens: ['cream', 'sand', 'peach', 'amber', 'orange', 'coral'] },
  { slot: 'hair', label: 'Pelo', tokens: ['night', 'line', 'violet', 'pink', 'orange', 'amber', 'teal', 'cream'] },
  { slot: 'shirt', label: 'Remera', tokens: ['pink', 'coral', 'orange', 'amber', 'teal', 'sky', 'violet', 'night', 'cream'] },
  { slot: 'pants', label: 'Pantalón', tokens: ['violet', 'line', 'panel', 'night', 'sky', 'teal', 'sand', 'coral'] },
];

/** Nombre de cada opción; las que se repiten entre slots van como "slot.opción". */
const NOMBRES_ESTILO: Record<string, string> = {
  corto: 'Corto',
  largo: 'Largo',
  rulos: 'Rulos',
  rapado: 'Rapado',
  'gorro.ninguno': 'Sin gorro',
  gorra: 'Gorra',
  sombrero: 'Sombrero',
  medio: 'Media',
  robusto: 'Robusta',
  pantalon: 'Pantalón',
  short: 'Short',
  pollera: 'Pollera',
  'anteojos.ninguno': 'Sin anteojos',
  lentes: 'Anteojos',
  sol: 'De sol',
  ninguna: 'Sin barba',
  barba: 'Barba',
  bigote: 'Bigote',
  simple: 'Simples',
  pestanas: 'Con pestañas',
};

const ESTILOS: readonly { slot: EstiloSlot; label: string }[] = [
  { slot: 'pelo', label: 'Peinado' },
  { slot: 'gorro', label: 'Gorro' },
  { slot: 'anteojos', label: 'Anteojos' },
  { slot: 'barba', label: 'Barba' },
  { slot: 'cara', label: 'Ojos' },
  { slot: 'cuerpo', label: 'Contextura' },
  { slot: 'abajo', label: 'Abajo' },
];

/** Selector de personaje (tecla C): cambia colores y estilo del sprite en vivo y los guarda. */
export default function CharacterSelector({ store }: Props) {
  countRender('selector');
  const abierto = useStore(store, (s) => s.selectorAbierto);
  const personaje = useStore(store, (s) => s.personaje);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const previewRef = useRef<HTMLCanvasElement>(null);
  const titleId = useId();
  const palette = useMemo(() => readPalette(), []);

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
    const colors = {
      skin: palette[personaje.skin],
      shirt: palette[personaje.shirt],
      hair: palette[personaje.hair],
      pants: palette[personaje.pants],
    };
    drawCharacterPreview(canvas, cachedCharacterSheet(palette, estiloDe(personaje)), colors, palette);
  }, [personaje, palette]);

  const elegir = <S extends keyof Personaje>(slot: S, value: Personaje[S]) => {
    store.getState().setPersonaje({ ...store.getState().personaje, [slot]: value });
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
      className="hud-dialog pointer-events-auto m-auto max-h-[calc(100dvh-2rem)] w-[min(40rem,calc(100vw-2rem))] overflow-y-auto border-4 border-night bg-cream p-0 text-night shadow-[8px_8px_0_var(--night)] backdrop:bg-night/70"
    >
      <div className="sky-sunset h-3" aria-hidden="true" />
      <div className="grid gap-6 p-6 sm:grid-cols-[auto_1fr] sm:p-8">
        <canvas
          ref={previewRef}
          width={32}
          height={48}
          role="img"
          aria-label="Vista previa del personaje"
          className="mx-auto h-48 w-32 border-2 border-night bg-sand [image-rendering:pixelated] sm:sticky sm:top-0"
        />
        <div className="grid content-start gap-4">
          <h2 id={titleId} tabIndex={-1} className="font-display text-3xl uppercase leading-none outline-none">
            Tu personaje
          </h2>
          <button
            type="button"
            onClick={() => store.getState().abrirDni()}
            className="justify-self-start border-2 border-night bg-amber px-3 py-1 font-mono text-sm shadow-[3px_3px_0_var(--night)]"
          >
            Armarlo con tu nombre (DNI)
          </button>
          {ESTILOS.map(({ slot, label }) => (
            <fieldset key={slot}>
              <legend className="font-mono text-sm">{label}</legend>
              <div className="mt-2 flex flex-wrap gap-2">
                {OPCIONES_ESTILO[slot].map((opcion) => (
                  <label key={opcion} className="cursor-pointer">
                    <input
                      type="radio"
                      name={`${titleId}-${slot}`}
                      value={opcion}
                      checked={personaje[slot] === opcion}
                      onChange={() => elegir(slot, opcion as Personaje[typeof slot])}
                      className="peer sr-only"
                    />
                    <span className="block border-2 border-night px-3 py-1 font-mono text-sm peer-checked:bg-night peer-checked:text-cream peer-focus-visible:outline-2 peer-focus-visible:outline-offset-4 peer-focus-visible:outline-pink">
                      {NOMBRES_ESTILO[`${slot}.${opcion}`] ?? NOMBRES_ESTILO[opcion] ?? opcion}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
          {COLORES.map(({ slot, label, tokens }) => (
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
