import type { Ubicacion } from '@/lib/ubicaciones';
import { footprintRect, type CollisionGrid, type Footprint } from './collision';

/** Punto del mapa donde se entra a una sección del portfolio. */
export interface Zone {
  ubicacion: Ubicacion;
  x: number;
  z: number;
}

export const ZONE_ENTER_RADIUS = 1.5;
/** Mayor que el de entrada: parado sobre el borde, el prompt no titila. */
export const ZONE_EXIT_RADIUS = 1.8;

export class ZoneTracker {
  private currentZone: Zone | null = null;

  constructor(
    readonly zones: readonly Zone[],
    readonly enterRadius = ZONE_ENTER_RADIUS,
    readonly exitRadius = ZONE_EXIT_RADIUS,
  ) {}

  get current() {
    return this.currentZone;
  }

  /** Mantiene la zona actual hasta salir de su radio de salida; si no, toma la más cercana dentro del de entrada. */
  update(x: number, z: number): Zone | null {
    const distance = (zone: Zone) => Math.hypot(zone.x - x, zone.z - z);
    if (this.currentZone && distance(this.currentZone) <= this.exitRadius) return this.currentZone;

    let best: Zone | null = null;
    let bestDistance = this.enterRadius;
    for (const zone of this.zones) {
      const d = distance(zone);
      if (d <= bestDistance) {
        best = zone;
        bestDistance = d;
      }
    }
    this.currentZone = best;
    return best;
  }
}

/** Una zona sirve si alguna posición legal de los pies queda dentro de su radio de entrada. */
export function isZoneReachable(
  zone: Zone,
  grid: CollisionGrid,
  footprint: Footprint,
  radius = ZONE_ENTER_RADIUS,
  step = 0.1,
) {
  for (let dx = -radius; dx <= radius; dx += step) {
    for (let dz = -radius; dz <= radius; dz += step) {
      if (Math.hypot(dx, dz) > radius) continue;
      if (!grid.overlaps(footprintRect(zone.x + dx, zone.z + dz, footprint))) return true;
    }
  }
  return false;
}
