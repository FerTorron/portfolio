/*
 * Colisiones sin motor de física: una grilla booleana en el plano XZ y una caja
 * (AABB) en los pies de cada entidad. Todo es lógica pura, testeada en
 * collision.test.ts.
 */

/** Rectángulo en el plano XZ. El borde máximo es abierto: tocar una celda no es invadirla. */
export interface Rect {
  minX: number;
  minZ: number;
  maxX: number;
  maxZ: number;
}

/** Media caja de los pies. */
export interface Footprint {
  halfX: number;
  halfZ: number;
}

export interface MoveResult {
  x: number;
  z: number;
  blockedX: boolean;
  blockedZ: boolean;
}

// Tolerancia para que un borde apoyado exactamente sobre una línea de la grilla
// no cuente como invasión por error de punto flotante.
const EPSILON = 1e-7;

export class CollisionGrid {
  private readonly cells: Uint8Array;

  constructor(
    readonly columns: number,
    readonly rows: number,
    readonly originX: number,
    readonly originZ: number,
    readonly cellSize = 1,
  ) {
    this.cells = new Uint8Array(columns * rows);
  }

  /** Fuera de la grilla todo está bloqueado: el borde del mapa es una pared. */
  isBlockedCell(col: number, row: number): boolean {
    if (col < 0 || row < 0 || col >= this.columns || row >= this.rows) return true;
    return this.cells[row * this.columns + col] === 1;
  }

  setBlockedCell(col: number, row: number, blocked = true) {
    if (col < 0 || row < 0 || col >= this.columns || row >= this.rows) return;
    this.cells[row * this.columns + col] = blocked ? 1 : 0;
  }

  /** Bloquea todas las celdas que el rectángulo invade. */
  blockRect(rect: Rect) {
    const [c0, c1] = this.span(rect.minX, rect.maxX, this.originX);
    const [r0, r1] = this.span(rect.minZ, rect.maxZ, this.originZ);
    for (let row = r0; row <= r1; row++) {
      for (let col = c0; col <= c1; col++) this.setBlockedCell(col, row);
    }
  }

  /** Celdas bloqueadas (o fuera de la grilla) que invade el rectángulo. */
  countBlocked(rect: Rect): number {
    const [c0, c1] = this.span(rect.minX, rect.maxX, this.originX);
    const [r0, r1] = this.span(rect.minZ, rect.maxZ, this.originZ);
    let count = 0;
    for (let row = r0; row <= r1; row++) {
      for (let col = c0; col <= c1; col++) {
        if (this.isBlockedCell(col, row)) count++;
      }
    }
    return count;
  }

  overlaps(rect: Rect): boolean {
    const [c0, c1] = this.span(rect.minX, rect.maxX, this.originX);
    const [r0, r1] = this.span(rect.minZ, rect.maxZ, this.originZ);
    for (let row = r0; row <= r1; row++) {
      for (let col = c0; col <= c1; col++) {
        if (this.isBlockedCell(col, row)) return true;
      }
    }
    return false;
  }

  cellAt(x: number, z: number) {
    return {
      col: Math.floor((x - this.originX) / this.cellSize),
      row: Math.floor((z - this.originZ) / this.cellSize),
    };
  }

  /** Celdas bloqueadas dentro de la grilla (para el overlay de debug). */
  blockedCells(): { col: number; row: number }[] {
    const result: { col: number; row: number }[] = [];
    for (let row = 0; row < this.rows; row++) {
      for (let col = 0; col < this.columns; col++) {
        if (this.cells[row * this.columns + col] === 1) result.push({ col, row });
      }
    }
    return result;
  }

  /** Primera y última celda invadidas por [min, max) sobre un eje. */
  private span(min: number, max: number, origin: number): [number, number] {
    const first = Math.floor((min - origin) / this.cellSize + EPSILON);
    const last = Math.ceil((max - origin) / this.cellSize - EPSILON) - 1;
    return [first, last];
  }
}

/**
 * Celdas a las que se llega caminando desde (startX, startZ), recorriendo centros de
 * celdas vecinas en 4 direcciones. Asume una caja de pies que entra en una celda:
 * así, pasar entre dos centros libres vecinos solo toca esas dos celdas.
 * Devuelve claves `col,row`.
 */
export function reachableCells(grid: CollisionGrid, footprint: Footprint, startX: number, startZ: number) {
  if (footprint.halfX * 2 > grid.cellSize || footprint.halfZ * 2 > grid.cellSize) {
    throw new Error('reachableCells asume una caja de pies que entra en una celda');
  }
  const key = (col: number, row: number) => `${col},${row}`;
  const isFree = (col: number, row: number) =>
    !grid.overlaps(
      footprintRect(grid.originX + (col + 0.5) * grid.cellSize, grid.originZ + (row + 0.5) * grid.cellSize, footprint),
    );

  const visited = new Set<string>();
  const start = grid.cellAt(startX, startZ);
  if (!isFree(start.col, start.row)) return visited;

  const queue = [start];
  visited.add(key(start.col, start.row));
  for (let i = 0; i < queue.length; i++) {
    const cell = queue[i];
    if (!cell) continue;
    for (const [dc, dr] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const col = cell.col + dc;
      const row = cell.row + dr;
      if (visited.has(key(col, row)) || !isFree(col, row)) continue;
      visited.add(key(col, row));
      queue.push({ col, row });
    }
  }
  return visited;
}

export function footprintRect(x: number, z: number, footprint: Footprint): Rect {
  return {
    minX: x - footprint.halfX,
    maxX: x + footprint.halfX,
    minZ: z - footprint.halfZ,
    maxZ: z + footprint.halfZ,
  };
}

const rectsOverlap = (a: Rect, b: Rect) =>
  a.minX < b.maxX - EPSILON && a.maxX > b.minX + EPSILON && a.minZ < b.maxZ - EPSILON && a.maxZ > b.minZ + EPSILON;

/** Celdas bloqueadas más obstáculos dinámicos que invade el rectángulo. */
function countBlockers(grid: CollisionGrid, rect: Rect, obstacles: readonly Rect[]) {
  let count = grid.countBlocked(rect);
  for (const obstacle of obstacles) if (rectsOverlap(rect, obstacle)) count++;
  return count;
}

/**
 * Mueve la caja un eje por vez para que se deslice contra las paredes. Divide el
 * movimiento en pasos de media celda como máximo: con un frame lento no atraviesa
 * una pared de una celda de espesor. `obstacles` son cajas que se mueven (vehículos,
 * peatones) y bloquean igual que la grilla.
 */
export function moveAndSlide(
  grid: CollisionGrid,
  x: number,
  z: number,
  dx: number,
  dz: number,
  footprint: Footprint,
  obstacles: readonly Rect[] = [],
): MoveResult {
  const maxStep = grid.cellSize * 0.5;
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dz)) / maxStep));
  const stepX = dx / steps;
  const stepZ = dz / steps;
  let blockedX = false;
  let blockedZ = false;

  for (let i = 0; i < steps; i++) {
    if (stepX !== 0 && !blockedX) {
      const next = resolveAxis(grid, x, z, stepX, footprint, 'x', obstacles);
      x = next.value;
      blockedX = next.blocked;
    }
    if (stepZ !== 0 && !blockedZ) {
      const next = resolveAxis(grid, x, z, stepZ, footprint, 'z', obstacles);
      z = next.value;
      blockedZ = next.blocked;
    }
  }
  return { x, z, blockedX, blockedZ };
}

function resolveAxis(
  grid: CollisionGrid,
  x: number,
  z: number,
  step: number,
  footprint: Footprint,
  axis: 'x' | 'z',
  obstacles: readonly Rect[],
): { value: number; blocked: boolean } {
  const current = axis === 'x' ? x : z;
  const target = current + step;

  const moved = axis === 'x' ? footprintRect(target, z, footprint) : footprintRect(x, target, footprint);

  // Si ya estaba superpuesta (por ejemplo, apareció ahí) puede salir, pero no meterse más adentro.
  const alreadyInside = countBlockers(grid, footprintRect(x, z, footprint), obstacles);
  if (alreadyInside > 0) {
    return countBlockers(grid, moved, obstacles) <= alreadyInside
      ? { value: target, blocked: false }
      : { value: current, blocked: true };
  }

  const gridBlocks = grid.overlaps(moved);
  // Sin filter: esto corre por subpaso y por eje contra todos los vehículos y peatones.
  let obstacleBlocks = false;
  for (const o of obstacles) {
    if (rectsOverlap(moved, o)) {
      obstacleBlocks = true;
      break;
    }
  }
  if (!gridBlocks && !obstacleBlocks) return { value: target, blocked: false };

  // Se apoya la caja exactamente sobre el borde más cercano que la frena: el de la
  // celda nueva (un paso de media celda entra como mucho en una) o el del obstáculo.
  const half = axis === 'x' ? footprint.halfX : footprint.halfZ;
  const origin = axis === 'x' ? grid.originX : grid.originZ;
  const size = grid.cellSize;
  let limit = target;
  if (step > 0) {
    if (gridBlocks) limit = Math.floor((target + half - origin) / size + EPSILON) * size + origin - half;
    for (const o of obstacles) if (rectsOverlap(moved, o)) limit = Math.min(limit, (axis === 'x' ? o.minX : o.minZ) - half);
    return { value: Math.max(current, limit), blocked: true };
  }
  if (gridBlocks) limit = Math.ceil((target - half - origin) / size - EPSILON) * size + origin + half;
  for (const o of obstacles) if (rectsOverlap(moved, o)) limit = Math.max(limit, (axis === 'x' ? o.maxX : o.maxZ) + half);
  return { value: Math.min(current, limit), blocked: true };
}
