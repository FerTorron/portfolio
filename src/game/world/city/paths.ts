/*
 * Recorridos cerrados parametrizados por distancia: rectas y arcos. Los usan los
 * vehículos (circuito de la 9 de Julio) y los peatones (vueltas por las veredas).
 * Lógica pura, testeada en paths.test.ts.
 */

export type Segment =
  | { kind: 'line'; x0: number; z0: number; x1: number; z1: number }
  /** Arco de centro (cx, cz) y radio r, de ángulo a0 a a1 (radianes). Punto = (cx + r·cos a, cz + r·sin a). */
  | { kind: 'arc'; cx: number; cz: number; r: number; a0: number; a1: number };

export interface PathSample {
  x: number;
  z: number;
  /** Dirección de avance normalizada. */
  dirX: number;
  dirZ: number;
}

/** Corrimiento de x según z (la avenida que se abre frente a la plaza). */
export type DeformX = (x: number, z: number) => number;

const segmentLength = (s: Segment) =>
  s.kind === 'line' ? Math.hypot(s.x1 - s.x0, s.z1 - s.z0) : Math.abs(s.a1 - s.a0) * s.r;

export class LoopPath {
  readonly length: number;
  private readonly starts: number[] = [];

  constructor(readonly segments: readonly Segment[]) {
    if (segments.length === 0) throw new Error('Un recorrido necesita al menos un segmento');
    let total = 0;
    for (const segment of segments) {
      this.starts.push(total);
      total += segmentLength(segment);
    }
    this.length = total;
  }

  /** Posición y dirección a `distance` unidades del inicio (da vueltas). */
  sample(distance: number, out: PathSample): PathSample {
    const d = ((distance % this.length) + this.length) % this.length;
    // Búsqueda binaria: los recorridos curvos tienen cientos de tramos y se sondean mucho por frame.
    let lo = 0;
    let hi = this.starts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if ((this.starts[mid] ?? Infinity) <= d) lo = mid;
      else hi = mid - 1;
    }
    const segment = this.segments[lo];
    if (!segment) throw new Error('Segmento inexistente');
    const local = d - (this.starts[lo] ?? 0);

    if (segment.kind === 'line') {
      const len = segmentLength(segment) || 1;
      out.dirX = (segment.x1 - segment.x0) / len;
      out.dirZ = (segment.z1 - segment.z0) / len;
      out.x = segment.x0 + out.dirX * local;
      out.z = segment.z0 + out.dirZ * local;
    } else {
      const sign = segment.a1 >= segment.a0 ? 1 : -1;
      const angle = segment.a0 + (sign * local) / segment.r;
      out.x = segment.cx + segment.r * Math.cos(angle);
      out.z = segment.cz + segment.r * Math.sin(angle);
      out.dirX = -Math.sin(angle) * sign;
      out.dirZ = Math.cos(angle) * sign;
    }
    return out;
  }
}

export const emptySample = (): PathSample => ({ x: 0, z: 0, dirX: 0, dirZ: 1 });

/** Tramo recto a lo largo de z en x fija, deformado de a una unidad y con los tramos alineados unidos. */
function zLine(x: number, from: number, to: number, deformX?: DeformX): Segment[] {
  if (!deformX) return [{ kind: 'line', x0: x, z0: from, x1: x, z1: to }];
  const segments: Segment[] = [];
  const step = to > from ? 1 : -1;
  let z = from;
  let px = deformX(x, from);
  while (z !== to) {
    const next = step > 0 ? Math.min(to, z + 1) : Math.max(to, z - 1);
    const nx = deformX(x, next);
    const last = segments[segments.length - 1];
    if (last && last.kind === 'line' && last.x0 === last.x1 && px === nx && last.x1 === px) {
      last.z1 = next;
    } else {
      segments.push({ kind: 'line', x0: px, z0: z, x1: nx, z1: next });
    }
    z = next;
    px = nx;
  }
  return segments;
}

/**
 * Circuito de una avenida con cantero central: sube por `westX` hacia +z, gira en
 * `zEnd` y baja por `eastX` hacia -z, gira en `zStart` y vuelve. Mano derecha.
 * Con `deformX`, los tramos rectos siguen la curva de la plaza.
 */
export function avenueLoop(westX: number, eastX: number, zStart: number, zEnd: number, deformX?: DeformX) {
  const r = (eastX - westX) / 2;
  const cx = westX + r;
  return new LoopPath([
    ...zLine(westX, zStart, zEnd, deformX),
    { kind: 'arc', cx, cz: zEnd, r, a0: Math.PI, a1: 0 },
    ...zLine(eastX, zEnd, zStart, deformX),
    { kind: 'arc', cx, cz: zStart, r, a0: 0, a1: -Math.PI },
  ]);
}

/** Vuelta rectangular (sentido horario en el plano XZ visto desde arriba con z hacia abajo). */
export function rectLoop(x0: number, z0: number, x1: number, z1: number, deformX?: DeformX) {
  return new LoopPath([
    { kind: 'line', x0, z0, x1, z1: z0 },
    ...zLine(x1, z0, z1, deformX),
    { kind: 'line', x0: x1, z0: z1, x1: x0, z1 },
    ...zLine(x0, z1, z0, deformX),
  ]);
}

/** Vuelta elíptica aproximada con tramos rectos. */
export function ellipseLoop(cx: number, cz: number, rx: number, rz: number, steps = 48) {
  const segments: Segment[] = [];
  for (let i = 0; i < steps; i++) {
    const a0 = (i / steps) * Math.PI * 2;
    const a1 = ((i + 1) / steps) * Math.PI * 2;
    segments.push({
      kind: 'line',
      x0: cx + rx * Math.cos(a0),
      z0: cz + rz * Math.sin(a0),
      x1: cx + rx * Math.cos(a1),
      z1: cz + rz * Math.sin(a1),
    });
  }
  return new LoopPath(segments);
}
