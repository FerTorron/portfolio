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
    let index = this.segments.length - 1;
    for (let i = 1; i < this.starts.length; i++) {
      if ((this.starts[i] ?? Infinity) > d) {
        index = i - 1;
        break;
      }
    }
    const segment = this.segments[index];
    if (!segment) throw new Error('Segmento inexistente');
    const local = d - (this.starts[index] ?? 0);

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

/**
 * Circuito de una avenida con cantero central: sube por `westX` hacia +z, gira en
 * `zEnd` y baja por `eastX` hacia -z, gira en `zStart` y vuelve. Mano derecha.
 */
export function avenueLoop(westX: number, eastX: number, zStart: number, zEnd: number) {
  const r = (eastX - westX) / 2;
  const cx = westX + r;
  return new LoopPath([
    { kind: 'line', x0: westX, z0: zStart, x1: westX, z1: zEnd },
    { kind: 'arc', cx, cz: zEnd, r, a0: Math.PI, a1: 0 },
    { kind: 'line', x0: eastX, z0: zEnd, x1: eastX, z1: zStart },
    { kind: 'arc', cx, cz: zStart, r, a0: 0, a1: -Math.PI },
  ]);
}

/** Vuelta rectangular (sentido horario en el plano XZ visto desde arriba con z hacia abajo). */
export function rectLoop(x0: number, z0: number, x1: number, z1: number) {
  return new LoopPath([
    { kind: 'line', x0, z0, x1, z1: z0 },
    { kind: 'line', x0: x1, z0, x1, z1 },
    { kind: 'line', x0: x1, z0: z1, x1: x0, z1 },
    { kind: 'line', x0, z0: z1, x1: x0, z1: z0 },
  ]);
}
