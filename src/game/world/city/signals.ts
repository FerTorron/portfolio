/*
 * Semáforos de Vice Aires. Cada cruce tiene dos fases que nunca están en verde a la
 * vez: la avenida y la calle transversal, con los peatones que cruzan la avenida.
 * Entre una y otra queda un segundo en rojo para todos. Lógica pura, testeada en
 * signals.test.ts.
 */

export type LightState = 'verde' | 'amarillo' | 'rojo';
export type SignalPhase = 'avenida' | 'transversal';

export const LIGHT_CYCLE = { verde: 12, amarillo: 2.5, rojo: 7.5 } as const;
export const LIGHT_PERIOD = LIGHT_CYCLE.verde + LIGHT_CYCLE.amarillo + LIGHT_CYCLE.rojo;

/** Dentro del rojo de la avenida (14,5 a 22 s): verde y amarillo de la transversal. */
const CROSS_GREEN = [15.5, 19.5] as const;
const CROSS_AMBER = [19.5, 21] as const;
/** Los peatones arrancan con el rojo de la avenida y dejan de bajar a la calle antes del final. */
const WALK = [14.5, 20] as const;

const cycleTime = (timeSeconds: number, offset: number) =>
  (((timeSeconds + offset) % LIGHT_PERIOD) + LIGHT_PERIOD) % LIGHT_PERIOD;

export function vehicleLight(timeSeconds: number, offset: number): LightState {
  const t = cycleTime(timeSeconds, offset);
  if (t < LIGHT_CYCLE.verde) return 'verde';
  if (t < LIGHT_CYCLE.verde + LIGHT_CYCLE.amarillo) return 'amarillo';
  return 'rojo';
}

export function crossLight(timeSeconds: number, offset: number): LightState {
  const t = cycleTime(timeSeconds, offset);
  if (t >= CROSS_GREEN[0] && t < CROSS_GREEN[1]) return 'verde';
  if (t >= CROSS_AMBER[0] && t < CROSS_AMBER[1]) return 'amarillo';
  return 'rojo';
}

export const signalState = (phase: SignalPhase, timeSeconds: number, offset: number) =>
  phase === 'avenida' ? vehicleLight(timeSeconds, offset) : crossLight(timeSeconds, offset);

export function pedestriansMayCross(timeSeconds: number, offset: number) {
  const t = cycleTime(timeSeconds, offset);
  return t >= WALK[0] && t < WALK[1];
}
