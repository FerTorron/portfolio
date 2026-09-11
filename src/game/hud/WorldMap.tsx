import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type WheelEvent } from 'react';
import { useStore } from 'zustand';
import { readPalette } from '@/game/core/palette';
import type { GameStore } from '@/game/state/store';
import { drawScale, fitView, focusOn, mapOrigin, panBy, worldToMap, zoomAt, type MapSize, type MapView } from '@/game/world/map-view';
import type { MinimapData } from '@/game/world/minimap';
import type { ContenidoData } from '@/lib/contenido';
import { UBICACIONES, type Ubicacion } from '@/lib/ubicaciones';
import type { PlayerTracker } from './Minimap';
import { countRender } from './render-count';

interface Props {
  store: GameStore;
  data: MinimapData;
  contenido: ContenidoData;
  tracker: PlayerTracker;
}

interface AreaSize extends MapSize {
  dpr: number;
}

/** Nombres sobre el mapa, en coordenadas de mundo. */
const ETIQUETAS = [
  { texto: 'Av. 9 de Julio', x: 70, z: 110, vertical: true },
  { texto: 'Costanera', x: 70, z: 11, vertical: false },
  { texto: 'Río de la Plata', x: -20, z: 120, vertical: true },
];

/** Zoom con el que se abre, en píxeles CSS por unidad. */
const ZOOM_INICIAL = 5;
const PASO_TECLADO = 80;

/** Mapa de la ciudad (tecla M): zoom, arrastre, índice de lugares y destino. */
export default function WorldMap({ store, data, contenido, tracker }: Props) {
  countRender('mapa');
  const abierto = useStore(store, (s) => s.mapaAbierto);
  const visitadas = useStore(store, (s) => s.visitadas);
  const destino = useStore(store, (s) => s.destino);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const areaRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const playerRef = useRef<HTMLDivElement>(null);
  const arrowRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const [size, setSize] = useState<AreaSize>({ width: 1, height: 1, dpr: 1 });
  const [view, setView] = useState<MapView | null>(null);
  const [seleccion, setSeleccion] = useState<Ubicacion | null>(null);
  const needsFocus = useRef(false);
  const latest = useRef({ view, size });
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const palette = useMemo(() => readPalette(), []);

  const lugares = useMemo(
    () =>
      UBICACIONES.map((ubicacion) => ({
        ubicacion,
        lugar: contenido.lugares.find((l) => l.ubicacion === ubicacion),
        pin: data.pins.find((p) => p.id === ubicacion),
      })),
    [contenido, data],
  );

  // El mapa de colores a 1 px por unidad, armado una sola vez.
  const base = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = data.width;
    canvas.height = data.depth;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const image = ctx.createImageData(data.width, data.depth);
      for (let i = 0; i < data.width * data.depth; i++) {
        image.data[i * 4] = data.colors[i * 3] ?? 0;
        image.data[i * 4 + 1] = data.colors[i * 3 + 1] ?? 0;
        image.data[i * 4 + 2] = data.colors[i * 3 + 2] ?? 0;
        image.data[i * 4 + 3] = 255;
      }
      ctx.putImageData(image, 0, 0);
    }
    return canvas;
  }, [data]);

  useEffect(() => {
    latest.current = { view, size };
  });

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (abierto && !dialog.open) {
      dialog.showModal();
      needsFocus.current = true;
      setSeleccion(null);
      document.getElementById(titleId)?.focus();
    } else if (!abierto && dialog.open) {
      dialog.close();
    }
  }, [abierto, titleId]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const onClose = () => store.getState().cerrarMapa();
    dialog.addEventListener('close', onClose);
    return () => dialog.removeEventListener('close', onClose);
  }, [store]);

  useEffect(() => {
    const area = areaRef.current;
    if (!area || !abierto) return;
    const measure = () => {
      const rect = area.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      const width = Math.max(1, Math.round(rect.width * dpr));
      const height = Math.max(1, Math.round(rect.height * dpr));
      setSize((s) => (s.width === width && s.height === height && s.dpr === dpr ? s : { width, height, dpr }));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(area);
    return () => observer.disconnect();
  }, [abierto]);

  // Al abrir, centrado en el jugador; al cambiar el tamaño, la vista se vuelve a limitar.
  useEffect(() => {
    if (!abierto || size.width <= 1) return;
    if (needsFocus.current) {
      needsFocus.current = false;
      setView(focusOn(tracker.x, tracker.z, ZOOM_INICIAL * size.dpr, data, size));
    } else {
      setView((v) => (v ? zoomAt(v, 1, size.width / 2, size.height / 2, data, size) : fitView(data, size)));
    }
  }, [abierto, size, data, tracker]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !view) return;
    if (canvas.width !== size.width) canvas.width = size.width;
    if (canvas.height !== size.height) canvas.height = size.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = palette.sky;
    ctx.fillRect(0, 0, size.width, size.height);
    const o = mapOrigin(view, data, size);
    ctx.drawImage(base, o.x, o.y, data.width * o.scale, data.depth * o.scale);
    // Con zoom suficiente, cada edificio con su contorno: si no, la manzana es un bloque liso.
    if (o.scale >= 3) {
      ctx.lineWidth = 1;
      for (const b of data.buildings) {
        ctx.strokeStyle = b.landmark ? palette.night : palette.line;
        ctx.strokeRect(
          o.x + (b.x0 - data.originX) * o.scale + 0.5,
          o.y + (b.z0 - data.originZ) * o.scale + 0.5,
          (b.x1 - b.x0) * o.scale - 1,
          (b.z1 - b.z0) * o.scale - 1,
        );
      }
    }
  }, [view, size, base, data, palette]);

  // El jugador se mueve (y la cámara gira) con el mapa abierto: se sigue sin pasar por React.
  useEffect(() => {
    if (!abierto) return;
    let frame = 0;
    const tick = () => {
      frame = requestAnimationFrame(tick);
      const { view: v, size: s } = latest.current;
      const marker = playerRef.current;
      const arrow = arrowRef.current;
      if (!v || !marker || !arrow) return;
      const p = worldToMap(tracker.x, tracker.z, v, data, s);
      marker.style.transform = `translate(${p.x / s.dpr}px, ${p.y / s.dpr}px)`;
      // Hacia dónde queda "arriba" en la pantalla del juego.
      const yaw = (tracker.yaw * Math.PI) / 180;
      arrow.style.transform = `rotate(${Math.atan2(-Math.sin(yaw), Math.cos(yaw))}rad)`;
    };
    tick();
    return () => cancelAnimationFrame(frame);
  }, [abierto, data, tracker]);

  const elegir = (ubicacion: Ubicacion) => {
    setSeleccion(ubicacion);
    const pin = data.pins.find((p) => p.id === ubicacion);
    if (pin) setView((v) => focusOn(pin.x, pin.z, Math.max(v?.zoom ?? 0, ZOOM_INICIAL * size.dpr), data, size));
  };
  const zoom = (factor: number) => setView((v) => v && zoomAt(v, factor, size.width / 2, size.height / 2, data, size));
  const centrarEnMi = () => setView((v) => focusOn(tracker.x, tracker.z, v?.zoom ?? ZOOM_INICIAL * size.dpr, data, size));
  const cerrar = () => store.getState().cerrarMapa();

  const areaPoint = (event: { clientX: number; clientY: number }) => {
    const rect = areaRef.current?.getBoundingClientRect();
    return { x: (event.clientX - (rect?.left ?? 0)) * size.dpr, y: (event.clientY - (rect?.top ?? 0)) * size.dpr };
  };

  const onWheel = (event: WheelEvent<HTMLDivElement>) => {
    const p = areaPoint(event);
    const factor = Math.exp(-event.deltaY * 0.0015);
    setView((v) => v && zoomAt(v, factor, p.x, p.y, data, size));
  };

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    // Los pines son botones: si el área capturara el puntero, se perdería su click.
    if (event.target instanceof Element && event.target.closest('button')) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    pointers.current.set(event.pointerId, areaPoint(event));
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const previous = pointers.current.get(event.pointerId);
    if (!previous) return;
    const current = areaPoint(event);
    const others = [...pointers.current.entries()].filter(([id]) => id !== event.pointerId).map(([, p]) => p);
    const other = others[0];
    if (other) {
      // Pellizco: zoom por la distancia entre los dos dedos y arrastre por su punto medio.
      const before = Math.hypot(previous.x - other.x, previous.y - other.y);
      const after = Math.hypot(current.x - other.x, current.y - other.y);
      const mid = { x: (current.x + other.x) / 2, y: (current.y + other.y) / 2 };
      if (before > 0) setView((v) => v && zoomAt(v, after / before, mid.x, mid.y, data, size));
      setView((v) => v && panBy(v, (current.x - previous.x) / 2, (current.y - previous.y) / 2, data, size));
    } else {
      setView((v) => v && panBy(v, current.x - previous.x, current.y - previous.y, data, size));
    }
    pointers.current.set(event.pointerId, current);
  };

  const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    pointers.current.delete(event.pointerId);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDialogElement>) => {
    if (event.target instanceof HTMLElement && event.target.closest('aside')) return;
    const step = PASO_TECLADO * size.dpr;
    const moves: Record<string, [number, number]> = {
      ArrowUp: [0, -step],
      KeyW: [0, -step],
      ArrowDown: [0, step],
      KeyS: [0, step],
      ArrowLeft: [-step, 0],
      KeyA: [-step, 0],
      ArrowRight: [step, 0],
      KeyD: [step, 0],
    };
    const move = moves[event.code];
    if (move) {
      event.preventDefault();
      setView((v) => v && panBy(v, -move[0], -move[1], data, size));
    } else if (event.key === '+' || event.key === '=') {
      zoom(1.5);
    } else if (event.key === '-' || event.key === '_') {
      zoom(1 / 1.5);
    } else if (event.key === '0') {
      centrarEnMi();
    }
  };

  const seleccionado = lugares.find((l) => l.ubicacion === seleccion);
  const cssScale = view ? drawScale(view, data, size) / size.dpr : 1;
  const botonMapa =
    'grid size-10 place-items-center border-2 border-night bg-cream font-display text-2xl leading-none text-night shadow-[3px_3px_0_var(--night)]';

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onKeyDown={onKeyDown}
      className="hud-dialog pointer-events-auto m-auto h-[calc(100dvh-1rem)] w-[calc(100vw-1rem)] max-w-7xl overflow-hidden border-4 border-night bg-cream p-0 text-night shadow-[8px_8px_0_var(--night)] backdrop:bg-night/70"
    >
      <div className="flex h-full flex-col">
        <div className="sky-sunset h-3 shrink-0" aria-hidden="true" />
        <div className="flex shrink-0 items-center justify-between gap-4 px-4 py-2">
          <h2 id={titleId} tabIndex={-1} className="font-display text-2xl uppercase leading-none outline-none sm:text-3xl">
            Mapa de Vice Aires
          </h2>
          <button type="button" onClick={cerrar} className="font-mono text-sm underline underline-offset-4">
            Cerrar <span aria-hidden="true">(M o Esc)</span>
          </button>
        </div>

        <div className="grid min-h-0 flex-1 grid-rows-[3fr_2fr] border-t-4 border-night md:grid-cols-[1fr_20rem] md:grid-rows-1">
          <div
            ref={areaRef}
            onWheel={onWheel}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            className="relative min-h-0 cursor-grab touch-none select-none overflow-hidden bg-sky active:cursor-grabbing"
          >
            <canvas ref={canvasRef} aria-hidden="true" className="absolute inset-0 size-full" />

            {view &&
              ETIQUETAS.map((etiqueta) => {
                const p = worldToMap(etiqueta.x, etiqueta.z, view, data, size);
                return (
                  <span
                    key={etiqueta.texto}
                    aria-hidden="true"
                    className="pointer-events-none absolute left-0 top-0 whitespace-nowrap font-display text-sm uppercase tracking-widest text-cream opacity-90 drop-shadow-[2px_2px_0_var(--night)]"
                    style={{
                      transform: `translate(${p.x / size.dpr}px, ${p.y / size.dpr}px) translate(-50%, -50%)${etiqueta.vertical ? ' rotate(-90deg)' : ''}`,
                    }}
                  >
                    {etiqueta.texto}
                  </span>
                );
              })}

            {view &&
              lugares.map(({ ubicacion, lugar, pin }, i) => {
                if (!pin) return null;
                const p = worldToMap(pin.x, pin.z, view, data, size);
                const visitado = visitadas.includes(ubicacion);
                const elegido = seleccion === ubicacion;
                const esDestino = destino === ubicacion;
                return (
                  <button
                    key={ubicacion}
                    type="button"
                    onClick={() => elegir(ubicacion)}
                    aria-label={`${i + 1}. ${lugar?.nombre ?? ubicacion}${visitado ? ', visitado' : ''}${esDestino ? ', destino' : ''}`}
                    className="absolute left-0 top-0 flex items-center gap-1"
                    style={{ transform: `translate(${p.x / size.dpr}px, ${p.y / size.dpr}px) translate(-0.875rem, -0.875rem)` }}
                  >
                    <span
                      className={`grid size-7 place-items-center border-2 border-night font-mono text-xs font-bold ${visitado ? 'bg-teal text-night' : 'bg-pink text-cream'} ${elegido || esDestino ? 'shadow-[0_0_0_2px_var(--cream),0_0_0_5px_var(--violet)]' : 'shadow-[2px_2px_0_var(--night)]'}`}
                    >
                      {i + 1}
                    </span>
                    {(elegido || cssScale >= 4) && lugar && (
                      <span className="whitespace-nowrap border-2 border-night bg-cream px-1 font-mono text-xs text-night">{lugar.nombre}</span>
                    )}
                  </button>
                );
              })}

            <div ref={playerRef} className="pointer-events-none absolute left-0 top-0" aria-hidden="true">
              <div className="relative -translate-x-1/2 -translate-y-1/2">
                <div ref={arrowRef} className="relative grid size-10 place-items-center">
                  <span className="absolute -top-1 h-0 w-0 border-x-[8px] border-b-[12px] border-x-transparent border-b-night" />
                  <span className="size-5 rotate-45 border-[3px] border-night bg-amber" />
                </div>
                <span className="absolute left-1/2 top-full -translate-x-1/2 border-2 border-night bg-amber px-1 font-mono text-xs font-bold text-night">
                  VOS
                </span>
              </div>
            </div>

            <div className="absolute right-3 top-3 flex flex-col gap-2">
              <button type="button" onClick={() => zoom(1.5)} aria-label="Acercar" className={botonMapa}>
                +
              </button>
              <button type="button" onClick={() => zoom(1 / 1.5)} aria-label="Alejar" className={botonMapa}>
                −
              </button>
            </div>
            <div className="absolute bottom-3 left-3 flex flex-wrap gap-2">
              <button type="button" onClick={centrarEnMi} className="border-2 border-night bg-cream px-3 py-1 font-mono text-xs shadow-[3px_3px_0_var(--night)]">
                Centrar en mí
              </button>
              <button
                type="button"
                onClick={() => setView(fitView(data, size))}
                className="border-2 border-night bg-cream px-3 py-1 font-mono text-xs shadow-[3px_3px_0_var(--night)]"
              >
                Ver todo
              </button>
            </div>
          </div>

          <aside className="flex min-h-0 flex-col gap-3 overflow-y-auto border-t-4 border-night p-4 md:border-l-4 md:border-t-0">
            <h3 className="font-display text-xl uppercase leading-none">Lugares</h3>
            <ol className="grid gap-2">
              {lugares.map(({ ubicacion, lugar }, i) => {
                const visitado = visitadas.includes(ubicacion);
                return (
                  <li key={ubicacion}>
                    <button
                      type="button"
                      aria-pressed={seleccion === ubicacion}
                      onClick={() => elegir(ubicacion)}
                      className={`flex w-full items-center gap-3 border-2 border-night px-3 py-2 text-left ${seleccion === ubicacion ? 'bg-sand' : 'bg-cream'}`}
                    >
                      <span
                        className={`grid size-7 shrink-0 place-items-center border-2 border-night font-mono text-xs font-bold ${visitado ? 'bg-teal text-night' : 'bg-pink text-cream'}`}
                      >
                        {i + 1}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block font-display uppercase leading-tight">{lugar?.nombre ?? ubicacion}</span>
                        <span className="block font-mono text-xs">{lugar?.seccion}</span>
                      </span>
                      <span className="shrink-0 font-mono text-xs">
                        {destino === ubicacion ? 'Destino' : visitado ? 'Visitado' : ''}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>

            {seleccionado?.lugar && (
              <div className="border-2 border-night bg-sand p-3" aria-live="polite">
                <p className="font-mono text-xs">{seleccionado.lugar.seccion}</p>
                <p className="font-display text-xl uppercase leading-tight">{seleccionado.lugar.nombre}</p>
                {seleccionado.lugar.bajada && <p className="mt-1 text-sm leading-snug">{seleccionado.lugar.bajada}</p>}
                <p className="mt-2 font-mono text-xs">
                  {visitadas.includes(seleccionado.ubicacion) ? 'Ya lo visitaste.' : 'Todavía no lo visitaste.'}
                </p>
                <button
                  type="button"
                  onClick={() => store.getState().setDestino(destino === seleccionado.ubicacion ? null : seleccionado.ubicacion)}
                  className="mt-3 w-full border-2 border-night bg-violet px-3 py-1 font-display text-lg uppercase text-cream shadow-[3px_3px_0_var(--night)]"
                >
                  {destino === seleccionado.ubicacion ? 'Quitar destino' : 'Marcar como destino'}
                </button>
              </div>
            )}

            <div className="mt-auto grid gap-1 font-mono text-xs">
              <p>
                <span className="mr-2 inline-block size-3 rotate-45 border-2 border-night bg-amber align-middle" />
                Vos (la flecha es hacia dónde mira la cámara)
              </p>
              <p>
                <span className="mr-2 inline-block size-3 border-2 border-night bg-pink align-middle" />
                Sin visitar
              </p>
              <p>
                <span className="mr-2 inline-block size-3 border-2 border-night bg-teal align-middle" />
                Visitado
              </p>
              <p>
                <span className="mr-2 inline-block size-3 border-2 border-night bg-violet align-middle" />
                Destino (también en el minimapa)
              </p>
              <p className="opacity-70">Arrastrá para moverte · rueda o pellizco para zoom · 0 centra en vos</p>
            </div>
          </aside>
        </div>
      </div>
    </dialog>
  );
}
