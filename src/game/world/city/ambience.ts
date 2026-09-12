import type { AmbienceLevels } from '../scene';
import { AVENUE } from './layout';

/*
 * Cuánto se oye de cada capa del ambiente según dónde está el jugador: el tránsito
 * cerca de la 9 de Julio, las olas cerca del agua y los grillos de noche (la lluvia
 * los calla). Lógica pura, testeada en ambience.test.ts.
 */

/** Desde el borde de las calzadas, a esta distancia el tránsito ya no se oye. */
const TRAFFIC_REACH = 40;
/** Desde la orilla (norte y oeste), a esta distancia las olas ya no se oyen. */
const WAVES_REACH = 45;
const COAST_Z = 4;
const COAST_X = 0;

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

/** Aun con poco tránsito queda un rumor de fondo. */
const TRAFFIC_FLOOR = 0.3;

/** `traffic`: cuánto tránsito circula (0 a 1, según la hora). */
export function ambienceAt(x: number, z: number, night: number, rain: number, traffic = 1, out: AmbienceLevels = { trafico: 0, olas: 0, grillos: 0 }) {
  const roadHalf = (AVENUE.eastRoad[1] - AVENUE.westRoad[0]) / 2;
  const fromRoads = Math.max(0, Math.abs(x - AVENUE.centerX) - roadHalf);
  // La avenida empieza en la vuelta de la costanera: más al norte, solo la costanera.
  const fromTurn = Math.max(0, AVENUE.turnaround[0] - z);
  out.trafico = clamp01(1 - Math.hypot(fromRoads, fromTurn) / TRAFFIC_REACH) * (TRAFFIC_FLOOR + (1 - TRAFFIC_FLOOR) * clamp01(traffic));
  const fromWater = Math.max(0, Math.min(z - COAST_Z, x - COAST_X));
  out.olas = clamp01(1 - fromWater / WAVES_REACH);
  out.grillos = clamp01(night) * (1 - clamp01(rain));
  return out;
}
