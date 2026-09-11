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

/** Minimapa circular abajo a la izquierda, con su propio requestAnimationFrame. */
export default function Minimap({ data, tracker, store }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const visitadas = useStore(store, (s) => s.visitadas);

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
    };
    const image = ctx.createImageData(SIZE, SIZE);
    const visited = new Set<string>(visitadas);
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
      renderMinimap(image.data, SIZE, data, lastX, lastZ, style, visited, blink === 1, lastYaw);
      ctx.putImageData(image, 0, 0);
    };
    draw();
    return () => cancelAnimationFrame(frame);
  }, [data, tracker, visitadas]);

  return (
    // Con pantalla táctil ese rincón es del joystick.
    <div className="absolute bottom-4 left-4 hidden pointer-fine:sm:block">
      <canvas
        ref={canvasRef}
        width={SIZE}
        height={SIZE}
        role="img"
        aria-label="Minimapa de Vice Aires: los pines rosas son lugares sin visitar y los turquesa, visitados"
        className="block size-48 drop-shadow-[4px_4px_0_var(--night)] [image-rendering:pixelated]"
      />
    </div>
  );
}
