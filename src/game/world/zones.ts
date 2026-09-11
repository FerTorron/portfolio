import type { Ubicacion } from '@/lib/ubicaciones';

/** Punto del mapa donde se entra a una sección del portfolio. */
export interface Zone {
  ubicacion: Ubicacion;
  x: number;
  z: number;
}

export const ZONE_ENTER_RADIUS = 1.5;
/** Mayor que el de entrada: parado sobre el borde, el prompt no titila. */
export const ZONE_EXIT_RADIUS = 1.8;
/**
 * Distancia mínima entre dos zonas. Con menos, se puede estar dentro del anillo de
 * una sin haber salido todavía del radio de salida de la otra, y el prompt muestra
 * el lugar equivocado.
 */
export const MIN_ZONE_SEPARATION = ZONE_ENTER_RADIUS + ZONE_EXIT_RADIUS;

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
