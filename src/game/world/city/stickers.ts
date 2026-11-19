import type { PaletteToken } from '@/game/core/palette';

/*
 * Álbum de figuritas: una por tecnología con la que está hecho Vice Aires, escondidas por
 * la ciudad. Al pasar por encima se pegan solas en el álbum del teléfono. Lógica pura,
 * testeada en transit.test.ts (que también verifica que se llegue a todas caminando).
 */

export interface Sticker {
  id: string;
  nombre: string;
  /** Dos o tres letras de la fuente pixel para el álbum. */
  sigla: string;
  /** Fondo y letra de la figurita. */
  color: PaletteToken;
  ink: PaletteToken;
  x: number;
  z: number;
  /** Pista del álbum para la que falta. */
  pista: string;
}

export const STICKERS: readonly Sticker[] = [
  { id: 'astro', sigla: 'AS', nombre: 'Astro', color: 'violet', ink: 'cream', x: 68.5, z: 178.5, pista: 'Frente a las letras BA' },
  { id: 'react', sigla: 'RE', nombre: 'React', color: 'sky', ink: 'night', x: 41.5, z: 18.5, pista: 'La costanera' },
  { id: 'typescript', sigla: 'TS', nombre: 'TypeScript', color: 'teal', ink: 'cream', x: 41.5, z: 166.5, pista: 'Frente a la Torre Reclee' },
  { id: 'three', sigla: '3JS', nombre: 'three.js', color: 'night', ink: 'cream', x: 47.5, z: 186.5, pista: 'Cerca del lavadero' },
  { id: 'tailwind', sigla: 'TW', nombre: 'Tailwind', color: 'sky', ink: 'night', x: 73.5, z: 141.5, pista: 'El bulevar, pasando el cruce B' },
  { id: 'zustand', sigla: 'ZU', nombre: 'Zustand', color: 'amber', ink: 'night', x: 134.5, z: 15.5, pista: 'La rambla' },
  { id: 'howler', sigla: 'HW', nombre: 'Howler', color: 'orange', ink: 'night', x: 60.5, z: 19.5, pista: 'Cerca de la cabina' },
  { id: 'vitest', sigla: 'VT', nombre: 'Vitest', color: 'amber', ink: 'night', x: 69.5, z: 258.5, pista: 'El bulevar del sur' },
  { id: 'node', sigla: 'NJ', nombre: 'Node.js', color: 'teal', ink: 'night', x: 73.5, z: 228.5, pista: 'El bulevar, a la altura del taller' },
  { id: 'pnpm', sigla: 'PN', nombre: 'pnpm', color: 'pink', ink: 'cream', x: 46.5, z: 213, pista: 'Frente al Club de Sospechosos' },
  { id: 'git', sigla: 'GIT', nombre: 'Git', color: 'coral', ink: 'cream', x: 73.5, z: 72.5, pista: 'El bulevar, pasando el cruce A' },
  { id: 'vercel', sigla: 'VC', nombre: 'Vercel', color: 'night', ink: 'cream', x: 35.5, z: 12.5, pista: 'La arena, al oeste de la costanera' },
];

/** Pasando a esta distancia se junta. */
export const STICKER_RADIUS = 1.1;

export function stickerAt(x: number, z: number, collected: ReadonlySet<string>): Sticker | null {
  for (const sticker of STICKERS) {
    if (!collected.has(sticker.id) && Math.hypot(sticker.x - x, sticker.z - z) < STICKER_RADIUS) return sticker;
  }
  return null;
}
