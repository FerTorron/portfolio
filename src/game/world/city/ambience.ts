import type { AmbienceLevels } from '../scene';
import { AVENUE, PLAZA } from './layout';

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

/** Desde el centro de la plaza, a esta distancia ya no se oye a la gente. */
const PLAZA_REACH = 32;

/** `traffic` y `crowd`: cuánto tránsito y cuánta gente hay (0 a 1, según la hora). */
export function ambienceAt(
  x: number,
  z: number,
  night: number,
  rain: number,
  traffic = 1,
  crowd = 1,
  out: AmbienceLevels = { trafico: 0, olas: 0, grillos: 0, plaza: 0 },
) {
  // La gente de la plaza: más cerca del Obelisco, con más gente, y bajo si llueve.
  out.plaza = clamp01(1 - Math.hypot(x - PLAZA.centerX, z - PLAZA.cz) / PLAZA_REACH) * clamp01(crowd) * (1 - 0.6 * clamp01(rain));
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
