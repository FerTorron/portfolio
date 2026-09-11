import { useEffect, useRef, useState } from 'react';
import type { ContenidoData } from '@/lib/contenido';
import type { DebugPanel } from './core/debug';
import { Engine } from './core/engine';
import { KeyboardInput } from './core/input';
import HUD from './hud/HUD';
import { createGameStore } from './state/store';
import { StyleTest } from './world/style-test';

interface Props {
  data: ContenidoData;
}

const debugEnabled = () =>
  import.meta.env.DEV || new URLSearchParams(window.location.search).has('debug');

export default function Game({ data }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [store] = useState(createGameStore);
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
    running.onUpdate = (dt) => {
      test.update(dt, input.axis());
      const { x, z } = test.player.position;
      // El store solo notifica si la zona cambió: React no se entera de cada frame.
      store.getState().setZonaCercana(test.zones.update(x, z)?.ubicacion ?? null);
    };
    // E abre la zona cercana o cierra la que está abierta.
    input.onInteract = () => {
      const state = store.getState();
      if (state.zonaAbierta) state.cerrarZona();
      else if (state.zonaCercana) state.abrirZona(state.zonaCercana);
    };
    // Con un overlay abierto el jugador no se mueve y las teclas quedan para el overlay.
    const unsubscribe = store.subscribe((state) => {
      input.enabled = state.zonaAbierta === null;
    });
    running.start();

    let disposed = false;
    let panel: DebugPanel | undefined;
    if (debugEnabled()) {
      // lil-gui queda en un chunk aparte: no pesa en producción sin ?debug.
      import('./core/debug')
        .then(({ createDebugPanel }) => {
          if (!disposed) panel = createDebugPanel(running, test, data, store);
        })
        .catch((error: unknown) => console.warn('[vice-aires] no se pudo cargar el panel de debug', error));
    }

    return () => {
      disposed = true;
      unsubscribe();
      panel?.destroy();
      input.dispose();
      running.dispose();
      store.getState().cerrarZona();
      store.getState().setZonaCercana(null);
    };
  }, [data, store]);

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
      <HUD store={store} contenido={data} />
    </div>
  );
}
