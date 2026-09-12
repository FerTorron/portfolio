import type { Palette } from '@/game/core/palette';
import { seeded } from './city/layout';

/*
 * Lo que se ve del cielo detrás de la ciudad (en los bordes del mapa y con la cámara
 * alejada): estrellas y luna de noche, y nubes de píxeles que se corren de día. Dos
 * canvas a baja resolución entre el degradé CSS y el canvas del juego, agrandados sin
 * suavizado; la noche solo cambia su opacidad.
 */

/** Píxeles de pantalla por píxel del cielo. */
const SCALE = 3;

function drawStars(canvas: HTMLCanvasElement, p: Palette) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const random = seeded(401);
  const { width: w, height: h } = canvas;
  ctx.clearRect(0, 0, w, h);
  const count = Math.round((w * h) / 160);
  for (let i = 0; i < count; i++) {
    const big = random() < 0.08;
    ctx.fillStyle = random() < 0.25 ? p.sky : p.cream;
    ctx.fillRect(Math.floor(random() * w), Math.floor(random() * h * 0.75), big ? 2 : 1, big ? 2 : 1);
  }
  // Luna llena con dos manchas.
  const cx = Math.round(w * 0.82);
  const cy = Math.round(h * 0.16);
  const r = 7;
  for (let y = -r; y <= r; y++) {
    for (let x = -r; x <= r; x++) {
      if (x * x + y * y > r * r) continue;
      ctx.fillStyle = (x + 2) ** 2 + (y + 1) ** 2 < 5 || (x - 3) ** 2 + (y - 3) ** 2 < 3 ? p.sand : p.cream;
      ctx.fillRect(cx + x, cy + y, 1, 1);
    }
  }
}

function drawClouds(canvas: HTMLCanvasElement, p: Palette) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const random = seeded(733);
  const { width: w, height: h } = canvas;
  ctx.clearRect(0, 0, w, h);
  // El canvas mide dos pantallas: cada nube se repite una pantalla más allá y el corrimiento no tiene costura.
  const half = w / 2;
  for (let i = 0; i < 7; i++) {
    const x = Math.floor(random() * half);
    const y = Math.floor(8 + random() * h * 0.45);
    const size = 0.7 + random() * 0.8;
    for (const ox of [x, x + half]) {
      const rect = (dx: number, dy: number, rw: number, rh: number, color: string) => {
        ctx.fillStyle = color;
        ctx.fillRect(Math.round(ox + dx * size), Math.round(y + dy * size), Math.round(rw * size), Math.round(rh * size));
      };
      rect(0, 0, 30, 5, p.cream);
      rect(5, -4, 16, 4, p.cream);
      rect(10, -7, 8, 3, p.cream);
      rect(2, 5, 26, 2, p.sand);
    }
  }
}

export function createSkyLayer(container: HTMLElement, p: Palette) {
  const stars = document.createElement('canvas');
  const clouds = document.createElement('canvas');
  for (const canvas of [stars, clouds]) {
    canvas.setAttribute('aria-hidden', 'true');
    canvas.style.cssText = 'position:absolute;top:0;left:0;height:100%;image-rendering:pixelated;pointer-events:none;';
    container.appendChild(canvas);
  }
  stars.style.width = '100%';
  clouds.style.width = '200%';
  clouds.className = 'nubes-cielo';

  const draw = () => {
    const w = Math.max(1, Math.ceil(container.clientWidth / SCALE));
    const h = Math.max(1, Math.ceil(container.clientHeight / SCALE));
    stars.width = w;
    stars.height = h;
    clouds.width = w * 2;
    clouds.height = h;
    drawStars(stars, p);
    drawClouds(clouds, p);
  };
  draw();
  window.addEventListener('resize', draw);

  const layer = {
    /** 0 de día (nubes), 1 de noche (estrellas y luna). */
    setNight(amount: number) {
      stars.style.opacity = String(amount);
      clouds.style.opacity = String((1 - amount) * 0.9);
    },
    dispose() {
      window.removeEventListener('resize', draw);
      stars.remove();
      clouds.remove();
    },
  };
  layer.setNight(0);
  return layer;
}
