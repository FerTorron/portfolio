import { useEffect, useRef, useState } from 'react';
import type { ContenidoData } from '@/lib/contenido';
import type { DebugPanel } from './core/debug';
import { Engine } from './core/engine';
import { KeyboardInput } from './core/input';
import { StyleTest } from './world/style-test';

interface Props {
  data: ContenidoData;
}

const debugEnabled = () =>
  import.meta.env.DEV || new URLSearchParams(window.location.search).has('debug');

export default function Game({ data }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let engine: Engine | undefined;
    let test: StyleTest;
    try {
      engine = new Engine(host);
      test = new StyleTest(engine);
    } catch (error) {
      // Sin WebGL (GPU bloqueada, aceleración desactivada) o escena rota: se libera lo
      // que se haya creado y se ofrece la versión lectura.
      console.error('[vice-aires] no se pudo iniciar el juego', error);
      engine?.dispose();
      setFailed(true);
      return;
    }

    const running = engine;
    const input = new KeyboardInput();
    running.onUpdate = (dt) => test.update(dt, input.axis());
    running.start();

    let disposed = false;
    let panel: DebugPanel | undefined;
    if (debugEnabled()) {
      // lil-gui queda en un chunk aparte: no pesa en producción sin ?debug.
      import('./core/debug')
        .then(({ createDebugPanel }) => {
          if (!disposed) panel = createDebugPanel(running, test, data);
        })
        .catch((error: unknown) => console.warn('[vice-aires] no se pudo cargar el panel de debug', error));
    }

    return () => {
      disposed = true;
      panel?.destroy();
      input.dispose();
      running.dispose();
    };
  }, [data]);

  if (failed) {
    return (
      <div className="sky-sunset fixed inset-0 grid place-content-center gap-4 p-8 text-center text-night">
        <p className="font-display text-4xl uppercase">Vice Aires no pudo arrancar</p>
        <p>Tu navegador no tiene WebGL disponible.</p>
        <a href="/" className="font-mono underline underline-offset-4">
          Ir a la versión lectura
        </a>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 overflow-hidden">
      {/* El cielo no es geometría: el canvas es transparente y deja ver este degradé. */}
      <div className="sky-sunset absolute inset-0" aria-hidden="true" />
      <div ref={hostRef} className="absolute inset-0" />
    </div>
  );
}
