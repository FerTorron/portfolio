import type { Arma } from '@/game/world/city/weapons';

/** Siluetas de las armas en píxeles ("#"), apuntando a la derecha. */
export const SILUETAS: Record<Arma, readonly string[]> = {
  puno: [
    '.######...',
    '########..',
    '#.#.#.###.',
    '##########',
    '##########',
    '.########.',
    '..######..',
    '..######..',
  ],
  pistola: [
    '..............',
    '.############.',
    '##############',
    '.############.',
    '..####........',
    '...###........',
    '...####.......',
    '....###.......',
  ],
  ak: [
    '......................',
    '...............#......',
    '#####..###############',
    '######################',
    '#####..########.......',
    '#........##..##.......',
    '..........#..##.......',
    '.........##...........',
  ],
  bazuca: [
    '........##..............',
    '........##..............',
    '########################',
    '########################',
    '########################',
    '........##...##.........',
    '........##...##.........',
    '........................',
  ],
};

/** Silueta de un arma en píxeles: `scale` píxeles de pantalla por píxel del dibujo. */
export function WeaponIcon({ arma, scale = 2, color = 'currentColor' }: { arma: Arma; scale?: number; color?: string }) {
  const filas = SILUETAS[arma];
  const ancho = filas[0]?.length ?? 1;
  return (
    <svg
      viewBox={`0 0 ${ancho} ${filas.length}`}
      width={ancho * scale}
      height={filas.length * scale}
      shapeRendering="crispEdges"
      aria-hidden="true"
      className="block shrink-0"
    >
      {filas.flatMap((fila, y) => [...fila].map((c, x) => (c === '#' ? <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill={color} /> : null)))}
    </svg>
  );
}
