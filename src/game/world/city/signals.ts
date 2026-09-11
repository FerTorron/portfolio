/*
 * Ciclo de los semáforos de la 9 de Julio (para los vehículos). Lógica pura: la usan
 * el tránsito y las luces de los postes.
 */

export type LightState = 'verde' | 'amarillo' | 'rojo';

export const LIGHT_CYCLE = { verde: 12, amarillo: 2.5, rojo: 7.5 } as const;
export const LIGHT_PERIOD = LIGHT_CYCLE.verde + LIGHT_CYCLE.amarillo + LIGHT_CYCLE.rojo;

export function vehicleLight(timeSeconds: number, offset: number): LightState {
  const t = (((timeSeconds + offset) % LIGHT_PERIOD) + LIGHT_PERIOD) % LIGHT_PERIOD;
  if (t < LIGHT_CYCLE.verde) return 'verde';
  if (t < LIGHT_CYCLE.verde + LIGHT_CYCLE.amarillo) return 'amarillo';
  return 'rojo';
}
