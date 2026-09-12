import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useStore } from 'zustand';
import { readPalette } from '@/game/core/palette';
import { cachedCharacterSheet } from '@/game/entities/art/player-sheet';
import { PERSONAJE_POR_DEFECTO, estiloDe, type GameStore } from '@/game/state/store';
import { NOMBRE_MAX, SEXOS, SEXO_LABEL, avatarDe, hoyIso, nombreValido, type Sexo } from '@/game/state/vecino';
import { drawCharacterPreview } from './character-preview';
import { DniAcciones, DniCard } from './DniCard';

interface Props {
  store: GameStore;
}

const principal = 'border-2 border-night px-4 py-1 font-display text-lg uppercase shadow-[3px_3px_0_var(--night)]';

/**
 * Bienvenida con el DNI de Vice Aires: se abre sola la primera vez y desde el teléfono o
 * el selector. El nombre y el sexo arman el avatar, que cambia mientras se escribe.
 */
export default function DniDialog({ store }: Props) {
  const abierto = useStore(store, (s) => s.dniAbierto);
  const vecino = useStore(store, (s) => s.vecino);
  const personaje = useStore(store, (s) => s.personaje);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const previewRef = useRef<HTMLCanvasElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listoRef = useRef<HTMLHeadingElement>(null);
  const titleId = useId();
  const inputId = useId();
  const ayudaId = useId();
  const palette = useMemo(() => readPalette(), []);
  const [paso, setPaso] = useState<'formulario' | 'listo'>('formulario');
  const [nombre, setNombre] = useState('');
  const [sexo, setSexo] = useState<Sexo | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (abierto && !dialog.open) {
      const guardado = store.getState().vecino;
      setPaso('formulario');
      setNombre(guardado?.nombre ?? '');
      setSexo(guardado?.sexo ?? null);
      dialog.showModal();
      inputRef.current?.focus();
    } else if (!abierto && dialog.open) {
      dialog.close();
    }
  }, [abierto, store]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const onClose = () => store.getState().cerrarDni();
    dialog.addEventListener('close', onClose);
    return () => dialog.removeEventListener('close', onClose);
  }, [store]);

  useEffect(() => {
    if (paso === 'listo') listoRef.current?.focus();
  }, [paso]);

  const valido = nombreValido(nombre);
  const candidato = useMemo(() => (valido && sexo ? avatarDe(nombre, sexo) : null), [nombre, sexo, valido]);

  useEffect(() => {
    const canvas = previewRef.current;
    if (!canvas) return;
    const muestra = candidato ?? PERSONAJE_POR_DEFECTO;
    const colors = { skin: palette[muestra.skin], shirt: palette[muestra.shirt], hair: palette[muestra.hair], pants: palette[muestra.pants] };
    drawCharacterPreview(canvas, cachedCharacterSheet(palette, estiloDe(muestra)), colors, palette);
  }, [candidato, palette, paso]);

  const sacar = () => {
    if (!valido || !sexo) return;
    store.getState().sacarDni(nombre, sexo, hoyIso(new Date()));
    setPaso('listo');
  };
  const cerrar = () => store.getState().cerrarDni();
  const error = nombre.trim().length > 0 && !valido;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      className="hud-dialog pointer-events-auto m-auto max-h-[calc(100dvh-2rem)] w-[min(40rem,calc(100vw-2rem))] overflow-y-auto border-4 border-night bg-cream p-0 text-night shadow-[8px_8px_0_var(--night)] backdrop:bg-night/70"
    >
      <div className="sky-sunset h-3" aria-hidden="true" />
      {paso === 'formulario' || !vecino ? (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            sacar();
          }}
          className="grid gap-6 p-6 sm:grid-cols-[auto_1fr] sm:p-8"
        >
          <canvas
            ref={previewRef}
            width={32}
            height={48}
            role="img"
            aria-label={candidato ? 'Tu personaje' : 'Personaje de muestra'}
            className={`mx-auto h-48 w-32 border-2 border-night bg-sky [image-rendering:pixelated] ${candidato ? '' : 'opacity-40'}`}
          />
          <div className="grid content-start gap-4">
            <h2 id={titleId} className="font-display text-3xl uppercase leading-none">
              ¡Llegaste a Vice Aires!
            </h2>
            <p className="text-sm">
              Sacá tu DNI de vecino: tu nombre arma un personaje único. Con el mismo nombre sale siempre el mismo; cambiá una letra y sale otro.
            </p>
            <div className="grid gap-1">
              <label htmlFor={inputId} className="font-mono text-sm">
                ¿Cómo te llamás?
              </label>
              <input
                ref={inputRef}
                id={inputId}
                type="text"
                value={nombre}
                maxLength={NOMBRE_MAX}
                autoComplete="off"
                spellCheck={false}
                aria-invalid={error}
                aria-describedby={ayudaId}
                onChange={(event) => setNombre(event.target.value)}
                className="border-2 border-night bg-sand px-3 py-2 font-mono text-lg outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pink"
              />
              <p id={ayudaId} className={`font-mono text-xs ${error ? 'text-pink' : 'opacity-70'}`}>
                {error ? `Usá entre 2 y ${NOMBRE_MAX} letras, números, espacios, puntos o guiones.` : 'Queda guardado solo en este navegador.'}
              </p>
            </div>
            <fieldset>
              <legend className="font-mono text-sm">Sexo</legend>
              <div className="mt-2 flex flex-wrap gap-2">
                {SEXOS.map((opcion) => (
                  <label key={opcion} className="cursor-pointer">
                    <input
                      type="radio"
                      name={`${titleId}-sexo`}
                      value={opcion}
                      checked={sexo === opcion}
                      onChange={() => setSexo(opcion)}
                      className="peer sr-only"
                    />
                    <span className="block border-2 border-night px-3 py-1 font-mono text-sm peer-checked:bg-night peer-checked:text-cream peer-focus-visible:outline-2 peer-focus-visible:outline-offset-4 peer-focus-visible:outline-pink">
                      {SEXO_LABEL[opcion]}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <button type="submit" disabled={!valido || !sexo} className={`${principal} bg-pink text-cream disabled:opacity-50`}>
                Sacar el DNI
              </button>
              <button type="button" onClick={cerrar} className="font-mono text-sm underline underline-offset-4">
                {vecino ? 'Cancelar' : 'Entrar sin DNI'}
              </button>
            </div>
          </div>
        </form>
      ) : (
        <div className="grid gap-4 p-6 sm:p-8">
          <h2 id={titleId} ref={listoRef} tabIndex={-1} className="font-display text-3xl uppercase leading-none outline-none">
            ¡Listo, {vecino.nombre}!
          </h2>
          <p className="text-sm">Este es tu DNI de Vice Aires. Tu personaje ya camina así por la ciudad; lo retocás cuando quieras con C.</p>
          <div className="border-2 border-night shadow-[4px_4px_0_var(--night)]">
            <DniCard vecino={vecino} personaje={personaje} />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <DniAcciones vecino={vecino} personaje={personaje} />
            <button type="button" onClick={cerrar} className={`${principal} bg-pink text-cream`}>
              Entrar a la ciudad
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}
