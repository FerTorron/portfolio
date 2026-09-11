interface Props {
  visible: boolean;
}

/**
 * Pantalla de carga. La misma marca se usa como fallback estático de Astro mientras
 * baja el JS del juego, así no hay salto entre los dos.
 */
export default function LoadingScreen({ visible }: Props) {
  return (
    <div
      aria-hidden={!visible}
      className={`sky-sunset fixed inset-0 z-50 grid place-content-center gap-6 p-8 text-center transition-opacity duration-500 [transition-timing-function:steps(5,end)] ${visible ? 'opacity-100' : 'pointer-events-none opacity-0'}`}
    >
      <p className="font-display text-6xl uppercase leading-none text-cream drop-shadow-[4px_4px_0_var(--night)] sm:text-8xl">
        Vice Aires
      </p>
      <div className="mx-auto h-6 w-64 border-4 border-night bg-cream p-0.5">
        <div className="loading-bar h-full bg-pink" />
      </div>
      <p className="font-mono text-sm text-night">Cargando la 9 de Julio…</p>
      {visible && (
        <span role="status" className="sr-only">
          Cargando Vice Aires
        </span>
      )}
    </div>
  );
}
