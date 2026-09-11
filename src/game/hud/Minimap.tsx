import { useEffect, useRef } from 'react';
import { useStore } from 'zustand';
import { readPalette } from '@/game/core/palette';
import type { GameStore } from '@/game/state/store';
import { hexToRgb, renderMinimap, type MinimapData, type MinimapStyle } from '@/game/world/minimap';

/** Posición del jugador y giro de la cámara, que el motor actualiza cada frame sin pasar por React. */
export interface PlayerTracker {
  x: number;
  z: number;
  yaw: number;
}

interface Props {
  data: MinimapData;
  tracker: PlayerTracker;
  store: GameStore;
}

const SIZE = 96;
/** Moverse menos que esto no cambia ningún píxel que valga redibujar. */
const REDRAW_STEP = 0.35;

/** Minimapa circular abajo a la izquierda, con su propio requestAnimationFrame. Un click abre el mapa. */
export default function Minimap({ data, tracker, store }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const visitadas = useStore(store, (s) => s.visitadas);
  const destino = useStore(store, (s) => s.destino);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const p = readPalette();
    const style: MinimapStyle = {
      rim: hexToRgb(p.night),
      outside: hexToRgb(p.sky),
      player: hexToRgb(p.cream),
      playerAlt: hexToRgb(p.amber),
      outline: hexToRgb(p.night),
      pin: hexToRgb(p.pink),
      pinVisited: hexToRgb(p.teal),
      destination: hexToRgb(p.violet),
    };
    const image = ctx.createImageData(SIZE, SIZE);
    const visited = new Set<string>(visitadas);
    const pin = destino ? data.pins.find((candidate) => candidate.id === destino) : undefined;
    const destination = pin ? { x: pin.x, z: pin.z } : null;
    let frame = 0;
    let lastX = Number.NaN;
    let lastZ = Number.NaN;
    let lastBlink = -1;
    let lastYaw = Number.NaN;
    const draw = () => {
      frame = requestAnimationFrame(draw);
      const blink = Math.floor(performance.now() / 450) % 2;
      const still = Math.abs(tracker.x - lastX) < REDRAW_STEP && Math.abs(tracker.z - lastZ) < REDRAW_STEP;
      if (still && blink === lastBlink && tracker.yaw === lastYaw) return;
      if (!still) {
        lastX = tracker.x;
        lastZ = tracker.z;
      }
      lastBlink = blink;
      lastYaw = tracker.yaw;
      renderMinimap(image.data, SIZE, data, lastX, lastZ, style, visited, blink === 1, { yawDeg: lastYaw, destination });
      ctx.putImageData(image, 0, 0);
    };
    draw();
    return () => cancelAnimationFrame(frame);
  }, [data, tracker, visitadas, destino]);

  return (
    // Con pantalla táctil ese rincón es del joystick.
    <button
      type="button"
      onClick={() => store.getState().abrirMapa()}
      aria-label="Abrir el mapa (M)"
      title="Abrir el mapa (M)"
      className="pointer-events-auto absolute bottom-4 left-4 hidden rounded-full pointer-fine:sm:block"
    >
      <canvas
        ref={canvasRef}
        width={SIZE}
        height={SIZE}
        aria-hidden="true"
        className="block size-48 drop-shadow-[4px_4px_0_var(--night)] [image-rendering:pixelated]"
      />
    </button>
  );
}
