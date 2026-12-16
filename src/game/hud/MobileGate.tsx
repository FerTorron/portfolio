interface Props {
  onJugar: () => void;
}

/**
 * Con el celular: pantalla completa y acostado. En Android lo traba apaisado; en iPhone no
 * se puede (Safari no deja) y queda el aviso de girar el teléfono.
 */
export async function pedirHorizontal() {
  try {
    if (!document.fullscreenElement && document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    const orientation = screen.orientation as ScreenOrientation & { lock?: (o: 'landscape') => Promise<void> };
    await orientation.lock?.('landscape');
  } catch {
    // Sin permiso o sin soporte: se juega igual, con el aviso de girar.
  }
}

/** En un celular la experiencia por defecto es la versión lectura; `?jugar` la saltea. */
export function prefiereLectura() {
  if (typeof window === 'undefined') return false;
  if (new URLSearchParams(window.location.search).has('jugar')) return false;
  return window.matchMedia('(pointer: coarse) and (max-width: 820px)').matches;
}

export default function MobileGate({ onJugar }: Props) {
  return (
    <main className="sky-sunset fixed inset-0 grid place-content-center gap-6 overflow-y-auto p-6 text-center text-night">
      <p className="font-display text-6xl uppercase leading-none text-cream drop-shadow-[4px_4px_0_var(--night)]">
        Vice Aires
      </p>
      <div className="mx-auto max-w-sm border-4 border-night bg-cream p-5 text-left shadow-[6px_6px_0_var(--night)]">
        <h1 className="font-display text-2xl uppercase leading-tight">Esto es un juego</h1>
        <p className="mt-2 text-sm leading-relaxed">
          Vice Aires se recorre caminando por una ciudad en pixel art. En el celu se juega con controles táctiles, pero
          la versión lectura tiene todo el contenido y se lee mejor en una pantalla chica.
        </p>
        <div className="mt-4 grid gap-3">
          <a
            href="/"
            className="border-2 border-night bg-pink px-4 py-2 text-center font-display text-xl uppercase text-cream shadow-[3px_3px_0_var(--night)]"
          >
            Ir a la versión lectura
          </a>
          <button
            type="button"
            onClick={onJugar}
            className="border-2 border-night bg-cream px-4 py-2 font-display text-xl uppercase shadow-[3px_3px_0_var(--night)]"
          >
            Jugar igual
          </button>
        </div>
      </div>
    </main>
  );
}
